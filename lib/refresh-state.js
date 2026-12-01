const key = Symbol.for('central.refresh.state');
const state = globalThis[key] ||= { version: 0, updatedAt: null };

export function refreshState() {
 return { version: state.version, updatedAt: state.updatedAt };
}

export function bumpRefreshState() {
 state.version += 1;
 state.updatedAt = new Date().toISOString();
 return refreshState();
}
