interface RoomLifecycle {
  alarmAsync(): Promise<void>;
  onIdle(): void;
  onFailure(_error: Error): void;
}

export class RoomQueue {
  private timer?: ReturnType<typeof setTimeout>;
  private deadline: number | null = null;
  private queue = Promise.resolve();
  private pending = 0;
  private stopping = false;

  constructor(private readonly lifecycle: RoomLifecycle) {}

  ready() {
    return this.queue;
  }

  enqueue(_task: () => Promise<void>) {
    if (this.stopping) return;
    this.pending++;
    this.queue = this.queue.then(async () => {
      if (!this.stopping && this.deadline !== null && this.deadline <= Date.now()) await this.lifecycle.alarmAsync();
      await _task();
    }).catch(error => {
      this.stopping = true;
      clearTimeout(this.timer);
      this.lifecycle.onFailure(error);
    }).finally(() => {
      this.pending--;
      if (!this.pending && this.deadline === null) this.lifecycle.onIdle();
    });
  }

  async shutdownAsync() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.queue;
  }

  schedule(_deadline: number | null) {
    clearTimeout(this.timer);
    this.deadline = _deadline;
    if (_deadline === null || this.stopping) return;
    this.timer = setTimeout(() => {
      this.enqueue(async () => {
        if (this.deadline === _deadline && this.deadline > Date.now()) this.schedule(this.deadline);
      });
    }, Math.max(1, _deadline - Date.now()));
  }
}
