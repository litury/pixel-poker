import { createSignal, untrack } from "solid-js";

type Patch<State> = Partial<State> | ((_state: State) => Partial<State>);

export function createSnapshot<State extends object>(
  _initialize: (_set: (_patch: Patch<State>) => void, _get: () => State) => State
) {
  const getState = (): State => untrack(read);
  function setState(_patch: Patch<State>) {
    write(_previous => ({
      ..._previous,
      ...(typeof _patch === "function" ? _patch(_previous) : _patch)
    }));
  }
  const [read, write] = createSignal<State>(_initialize(setState, getState));
  function select<Value>(_selector: (_state: State) => Value) {
    return _selector(read());
  }
  return Object.assign(select, { getState, setState });
}
