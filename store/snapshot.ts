import { createSignal } from "solid-js";

type Patch<State> = Partial<State> | ((_state: State) => Partial<State>);

export function createSnapshot<State extends object>(
  _initialize: (_set: (_patch: Patch<State>) => void, _get: () => State) => State
) {
  const getState = (): State => current;
  function setState(_patch: Patch<State>) {
    current = { ...current, ...(typeof _patch === "function" ? _patch(current) : _patch) };
    write(() => current);
  }
  let current = _initialize(setState, getState);
  const [read, write] = createSignal<State>(() => current);
  function select<Value>(_selector: (_state: State) => Value) {
    return _selector(read());
  }
  return Object.assign(select, { getState, setState });
}
