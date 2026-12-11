import { useState } from 'react';
import { useRewards } from '../context/RewardContext.jsx';
import { Scissors } from 'lucide-react';

const CHOICES = ['rock', 'paper', 'scissors'];
const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

export default function Games() {
  const { addReward, state } = useRewards();
  const savedRps = state.games?.rps;
  const [choice, setChoice] = useState(null);
  const [opp, setOpp] = useState(null);
  const [result, setResult] = useState(null);
  const [score, setScore] = useState(() => ({
    w: Number(savedRps?.wins || 0),
    l: Number(savedRps?.losses || 0),
    d: Number(savedRps?.draws || 0),
  }));

  const play = (c) => {
    const o = CHOICES[Math.floor(Math.random() * 3)];
    setChoice(c); setOpp(o);
    if (c === o) { setResult('Draw'); setScore(s => ({ ...s, d: s.d + 1 })); addReward(1, 'game', 'RPS draw'); }
    else if (beats[c] === o) { setResult('Win'); setScore(s => ({ ...s, w: s.w + 1 })); addReward(5, 'game', 'RPS win'); }
    else { setResult('Lose'); setScore(s => ({ ...s, l: s.l + 1 })); }
  };

  return (
    <div>
      <div className="h1 mb">Games</div>
      <div className="card mb">
        <div className="h2 mb">Rock Paper Scissors</div>
        <div className="row" style={{ justifyContent: 'space-around', marginBottom: 12 }}>
          <div style={{ textAlign: 'center' }}><div className="muted">You</div><div style={{ fontSize: 28 }}>{choice || '—'}</div></div>
          <div style={{ textAlign: 'center' }}><div className="muted">Opponent</div><div style={{ fontSize: 28 }}>{opp || '—'}</div></div>
        </div>
        {result && <div style={{ textAlign: 'center', fontWeight: 700, color: '#22c55e', marginBottom: 12 }}>{result}</div>}
        <div className="grid-3">
          {CHOICES.map(c => (
            <button key={c} className="btn btn-secondary" onClick={() => play(c)}>{c}</button>
          ))}
        </div>
        <div className="muted mt">W:{score.w} L:{score.l} D:{score.d}</div>
      </div>
      <div className="card mb">
        <div className="h2 mb">Snake</div>
        <div className="muted">Coming soon — playable in next update.</div>
      </div>
      <div className="card">
        <div className="h2 mb">Action Game</div>
        <div className="muted">Coming soon — playable in next update.</div>
      </div>
    </div>
  );
}
