export class PositionCache {
  account = '';
  position = null;

  selectAccount(account) {
    const changed = account !== this.account;
    this.account = account;
    if (changed) this.clearPosition();
    return changed;
  }

  setPosition(position) {
    this.position = position;
  }

  clearPosition() {
    this.position = null;
  }
}
