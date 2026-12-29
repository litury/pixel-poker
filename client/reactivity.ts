import { createEffect, createMemo, createSignal, getOwner, onCleanup, runWithOwner, untrack } from "solid-js";

export function onMount(_run: () => void) {
  const owner = getOwner();
  createEffect(() => true, () => { runWithOwner(owner, _run); });
}

export function observe<Value>(_subscribe: (_notify: () => void) => () => void, _read: () => Value) {
  const [value, update] = createSignal<Value>(() => untrack(_read));
  onCleanup(_subscribe(() => update(() => _read())));
  return value;
}

export function watch(_dependencies: () => unknown[], _run: () => void | (() => unknown)) {
  const dependencies = createMemo(_dependencies, {
    equals: (_old, _next) => !!_old && _old.length === _next.length && _old.every((_item, _index) => Object.is(_item, _next[_index]))
  });
  createEffect(dependencies, () => _run());
}

export function reference<Value>(_value: Value): { current: Value };
export function reference<Value>(_value: Value | null): { current: Value | null };
export function reference<Value>(_value: Value | null) {
  return { current: _value };
}

export interface RefObject<Value> { current: Value }
