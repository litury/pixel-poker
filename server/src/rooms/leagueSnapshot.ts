import { newLeague, type LeagueState } from "../../../lib/room/league";

export function snapshot(_state: LeagueState) {
  return {
    users: [..._state.users],
    waiting: _state.waiting,
    matches: [...new Set(_state.matches.values())],
    results: [..._state.results],
    follows: [...(_state.follows ?? [])],
    revision: _state.revision,
    network:[..._state.network],
  };
}

export type LeagueSnapshot = ReturnType<typeof snapshot>;

export function restore(_saved?: LeagueSnapshot): LeagueState {
  const state = newLeague();
  if (!_saved) return state;
  state.users = new Map(_saved.users);
  state.waiting = [];
  state.results = new Map(_saved.results);
  state.follows = new Map(_saved.follows);
  state.revision = _saved.revision;
  state.network=new Map(_saved.network??[]);
  for (const match of _saved.matches) {
    for (const token of match.ids) state.matches.set(state.users.get(token)!.id, match);
  }
  return state;
}
