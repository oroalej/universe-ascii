import type { WebGLRenderer } from 'three';

/** Measurements that may be under way at the same time. They arrive a few frames later. */
const MOST = 4;

interface TimerQueries {
  readonly TIME_ELAPSED_EXT: number;
}

/** Measures how long the graphics card works on a frame, in browsers that allow it. */
export class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly queries: TimerQueries | null;
  private readonly open: WebGLQuery[] = [];
  private running = false;

  constructor(renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.queries = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  }

  start(): void {
    if (!this.queries || this.open.length >= MOST) return;
    const query = this.gl.createQuery();
    this.gl.beginQuery(this.queries.TIME_ELAPSED_EXT, query);
    this.open.push(query);
    this.running = true;
  }

  stop(): void {
    if (this.running) this.gl.endQuery(this.queries!.TIME_ELAPSED_EXT);
    this.running = false;
  }

  /** The next measurement that is done, in milliseconds. Null if there is none. */
  read(): number | null {
    const { gl } = this;
    const [oldest] = this.open;
    if (!oldest || !gl.getQueryParameter(oldest, gl.QUERY_RESULT_AVAILABLE)) return null;
    const nanoseconds = gl.getQueryParameter(oldest, gl.QUERY_RESULT) as number;
    gl.deleteQuery(oldest);
    this.open.shift();
    return nanoseconds / 1e6;
  }
}
