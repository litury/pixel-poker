interface RoomLifecycle {
  alarmAsync(): Promise<void>;
  onIdle(): void;
  onFailure(_error: Error): void;
}

export class RoomQueue {
  private p_timer?: ReturnType<typeof setTimeout>;
  private p_deadline: number | null = null;
  private p_queue = Promise.resolve();
  private p_pending = 0;
  private p_stopping = false;
  private p_failed = false;

  constructor(private readonly lifecycle: RoomLifecycle) {}

  ready() {
    return this.p_queue;
  }

  enqueue(_task: () => Promise<void>) {
    if (this.p_stopping) return;
    this.p_pending++;
    this.p_queue = this.p_queue.then(async () => {
      if (this.p_failed) return;
      if (!this.p_stopping && this.p_deadline !== null && this.p_deadline <= Date.now()) await this.lifecycle.alarmAsync();
      await _task();
    }).catch(error => {
      this.p_failed = true;
      this.p_stopping = true;
      clearTimeout(this.p_timer);
      this.lifecycle.onFailure(error);
    }).finally(() => {
      this.p_pending--;
      if (!this.p_stopping && !this.p_pending && this.p_deadline === null) this.lifecycle.onIdle();
    });
  }

  async shutdownAsync() {
    this.p_stopping = true;
    clearTimeout(this.p_timer);
    await this.p_queue;
  }

  schedule(_deadline: number | null) {
    clearTimeout(this.p_timer);
    this.p_deadline = _deadline;
    if (_deadline === null || this.p_stopping) return;
    this.p_timer = setTimeout(() => {
      this.enqueue(async () => {
        if (this.p_deadline === _deadline && this.p_deadline > Date.now()) this.schedule(this.p_deadline);
      });
    }, Math.max(1, _deadline - Date.now()));
  }
}
