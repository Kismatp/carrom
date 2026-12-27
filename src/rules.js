// Whose turn it is and what a stroke was worth. Based on the international rules, trimmed for a quick game.
export const PER_SIDE = 9;
export const QUEEN = 3; // points for covering her

export class Game {
  constructor(first = 0) {
    this.turn = first;
    this.colour = first ? ['b', 'w'] : ['w', 'b']; // white breaks
    this.left = { w: PER_SIDE, b: PER_SIDE };
    this.queen = 'board'; // 'board', 'waiting' (pocketed, not covered yet) or the player who covered her
    this.due = [0, 0]; // penalty coins owed by someone who had none to give
    this.winner = null;
    this.strokes = 0;
  }
  mine(p = this.turn) { return this.colour[p]; }
  left_(p) { return this.left[this.colour[p]]; }
  /** You may take the queen once one of your own coins is in. */
  queenOpen(p = this.turn) { return this.queen === 'board' && this.left_(p) < PER_SIDE; }

  /**
   * went: kinds pocketed in this stroke, in order.
   * Returns { back: coins to return to the middle, news: what happened, again: same player shoots }.
   */
  stroke(went) {
    const me = this.turn;
    const mine = this.colour[me];
    const theirs = this.colour[1 - me];
    const count = (k) => went.filter((x) => x === k).length;
    const own = count(mine);
    const opp = count(theirs);
    const foul = went.includes('s');
    const waiting = this.queen === 'waiting';
    const back = [];
    const news = [];
    this.strokes++;
    this.left[mine] -= own;
    this.left[theirs] -= opp;
    const giveBack = (kind) => { this.left[kind]++; back.push(kind); };
    const queenHome = () => { this.queen = 'board'; back.push('q'); news.push('queenBack'); };
    let again = false;

    if (foul) {
      // The striker went in: this stroke's coins come back, and one more.
      news.push('foul');
      for (let i = 0; i < own; i++) giveBack(mine);
      if (waiting || went.includes('q')) queenHome();
      this.due[me]++;
    } else {
      again = own > 0;
      if (went.includes('q')) {
        if (own) { this.queen = me; news.push('cover'); } else if (this.left[mine] < PER_SIDE) { this.queen = 'waiting'; again = true; news.push('queen'); } else { queenHome(); }
      } else if (waiting) {
        if (own) { this.queen = me; news.push('cover'); } else queenHome();
      }
      if (own) news.unshift('own');
    }
    if (opp) news.push('opp');
    while (this.due[me] && this.left[mine] < PER_SIDE) { this.due[me]--; giveBack(mine); }

    // Nobody may finish while the queen is still in play.
    const queenDone = this.queen === 0 || this.queen === 1;
    if (!queenDone) {
      if (this.left[mine] === 0) { giveBack(mine); again = false; news.push('early'); if (this.queen === 'waiting') queenHome(); }
      if (this.left[theirs] === 0) { giveBack(theirs); news.push('early'); }
    }
    if (this.left[mine] === 0) this.winner = me;
    else if (this.left[theirs] === 0) this.winner = 1 - me;
    if (this.winner !== null) {
      const loser = 1 - this.winner;
      this.points = this.left_(loser) + (this.queen === this.winner ? QUEEN : 0);
      news.push('win');
      again = false;
    } else if (!again) this.turn = 1 - me;
    if (!again && this.queen === 'waiting') queenHome();
    return { back, news, again };
  }
  copy() { const g = new Game(); Object.assign(g, this, { colour: [...this.colour], left: { ...this.left }, due: [...this.due] }); return g; }
}
