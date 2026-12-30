/// <reference types="@webgpu/types" />
import { KernelProblem, replicateLabels, RESULT_WORDS } from '../engine/integerKernel';
import { BLOCK_CONTESTS, KERNEL_WGSL, kernelUniforms, LABEL_STRIDE } from '../engine/integerKernelWgsl';
import { MAX_GPU_BATCH, ReplicateEngine, SlowGpuError } from './nullTestQueue';

/**
 * Motor do teste contra o acaso na placa de vídeo. Único arquivo que usa WebGPU.
 * Regras na seção 7 de `docs/calculo-gpu.md`.
 *
 * Ele só calcula, fatia os envios e lança erro. Conferência e volta para a CPU
 * ficam em `nullTestQueue.ts`.
 */

const WORKGROUP_SIZE = 64;
/** Limite padrão de grupos por dimensão no WebGPU. */
const MAX_UNITS = 65_535 * WORKGROUP_SIZE;
/** Envios curtos deixam a GPU livre para desenhar a tela. */
const TARGET_SUBMIT_MS = 60;
const MAX_SMALLEST_SUBMIT_MS = 200;
const MAX_SUBMIT_MS = 1_000;
const RESPONSE_TIMEOUT_MS = 5_000;
const COMPILE_TIMEOUT_MS = 15_000;

/** `null` quando não há GPU de verdade. Só o teste automatizado aceita adaptador por software. */
export async function requestNullTestAdapter(
  { allowSoftware = false }: { allowSoftware?: boolean } = {},
): Promise<GPUAdapter | null> {
  if (typeof navigator === 'undefined' || !navigator.gpu) return null;
  try {
    const adapter = await withTimeout(
      navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }),
      RESPONSE_TIMEOUT_MS,
    );
    if (adapter === null || (adapter.info.isFallbackAdapter && !allowSoftware)) return null;
    return adapter;
  } catch {
    return null;
  }
}

export async function createGpuEngine(adapter: GPUAdapter, problem: KernelProblem): Promise<ReplicateEngine> {
  const device = await withTimeout(adapter.requestDevice(), COMPILE_TIMEOUT_MS);
  try {
    return await prepareEngine(device, problem);
  } catch (error) {
    device.destroy();
    throw error;
  }
}

async function prepareEngine(device: GPUDevice, problem: KernelProblem): Promise<ReplicateEngine> {
  let failure: Error | null = null;
  const lost = device.lost.then(({ message }) => {
    failure ??= new Error(`GPU perdida: ${message}`);
    throw failure;
  });
  // Sem envio em andamento, ninguém espera por `lost`.
  lost.catch(() => undefined);
  device.addEventListener('uncapturederror', ({ error }) => {
    failure ??= new Error(error.message);
  });
  const respond = <T>(operation: Promise<T>, timeout = RESPONSE_TIMEOUT_MS): Promise<T> =>
    withTimeout(Promise.race([operation, lost]), timeout);

  device.pushErrorScope('out-of-memory');
  device.pushErrorScope('validation');
  const compiling = device.createComputePipelineAsync({
    layout: 'auto',
    compute: { module: device.createShaderModule({ code: KERNEL_WGSL }), entryPoint: 'main' },
  });

  const { STORAGE, UNIFORM, COPY_SRC, COPY_DST, MAP_READ } = GPUBufferUsage;
  const upload = (data: Uint32Array | Int32Array, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: data.byteLength, usage: usage | COPY_DST });
    device.queue.writeBuffer(buffer, 0, Uint32Array.from(data));
    return buffer;
  };
  const totalsSize = MAX_GPU_BATCH * RESULT_WORDS * Uint32Array.BYTES_PER_ELEMENT;
  const uniforms = upload(kernelUniforms(problem, 0, 0, 0), UNIFORM);
  const labels = upload(new Uint32Array(MAX_GPU_BATCH * LABEL_STRIDE), STORAGE);
  const totals = device.createBuffer({ size: totalsSize, usage: STORAGE | COPY_SRC | COPY_DST });
  const readback = device.createBuffer({ size: totalsSize, usage: MAP_READ | COPY_DST });
  const buffers = [
    uniforms,
    upload(problem.weights, STORAGE),
    upload(problem.popularity, STORAGE),
    upload(problem.draws, STORAGE),
    labels,
    totals,
  ];
  const scopes = Promise.all([device.popErrorScope(), device.popErrorScope()]);

  const pipeline = await respond(compiling, COMPILE_TIMEOUT_MS);
  const error = (await respond(scopes)).find((entry) => entry !== null);
  if (error) throw new Error(error.message);
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })),
  });

  const blocks = Math.ceil(problem.contests / BLOCK_CONTESTS);
  /** Continua no lote seguinte. */
  let unitsPerSubmit = WORKGROUP_SIZE;

  return {
    kind: 'gpu',
    close: () => device.destroy(),
    async run(first, count) {
      if (count < 1 || count > MAX_GPU_BATCH) {
        throw new RangeError(`Lote da GPU deve ter de 1 a ${MAX_GPU_BATCH} repetições (recebido: ${count})`);
      }
      const batchLabels = new Uint32Array(count * LABEL_STRIDE);
      for (let index = 0; index < count; index++) {
        batchLabels.set(replicateLabels(problem, first + index), index * LABEL_STRIDE);
      }
      device.queue.writeBuffer(labels, 0, batchLabels);

      const units = blocks * count;
      const resultSize = count * RESULT_WORDS * Uint32Array.BYTES_PER_ELEMENT;
      for (let start = 0; start < units;) {
        const end = Math.min(units, start + unitsPerSubmit);
        device.queue.writeBuffer(uniforms, 0, kernelUniforms(problem, first, start, end));
        const encoder = device.createCommandEncoder();
        if (start === 0) encoder.clearBuffer(totals);
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.dispatchWorkgroups(Math.ceil((end - start) / WORKGROUP_SIZE));
        pass.end();
        if (end === units) encoder.copyBufferToBuffer(totals, 0, readback, 0, resultSize);

        const submitted = performance.now();
        device.queue.submit([encoder.finish()]);
        await respond(device.queue.onSubmittedWorkDone());
        if (failure !== null) throw failure;
        const elapsed = performance.now() - submitted;
        if (elapsed > MAX_SUBMIT_MS || (unitsPerSubmit === WORKGROUP_SIZE && elapsed > MAX_SMALLEST_SUBMIT_MS)) {
          throw new SlowGpuError(`Envio de ${end - start} blocos levou ${Math.round(elapsed)} ms`);
        }
        unitsPerSubmit = nextSubmitSize(unitsPerSubmit, end - start, elapsed);
        start = end;
      }

      await respond(readback.mapAsync(GPUMapMode.READ, 0, resultSize));
      const result = new Uint32Array(readback.getMappedRange(0, resultSize).slice(0));
      readback.unmap();
      return result;
    },
  };
}

/** Mira `TARGET_SUBMIT_MS`. A sobra do fim do lote, menor que o envio, não serve para aumentar. */
function nextSubmitSize(size: number, sent: number, elapsed: number): number {
  const growth = sent < size ? 1 : 2;
  const scaled = size * Math.min(growth, Math.max(0.25, TARGET_SUBMIT_MS / elapsed));
  return Math.min(MAX_UNITS, Math.max(WORKGROUP_SIZE, Math.floor(scaled / WORKGROUP_SIZE) * WORKGROUP_SIZE));
}

function withTimeout<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('A GPU não respondeu a tempo')), milliseconds);
    operation.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
