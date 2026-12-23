import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, RefreshCw, Search, X } from 'lucide-react';
import { apiRequest } from '../services/api.js';

export default function AdminQuizPanel() {
  const [data, setData] = useState({ totalCount: 0, categories: [], questions: [], reports: [] });
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    id: '',
    category: 'General Knowledge',
    difficulty: 'easy',
    text: '',
    opt0: '',
    opt1: '',
    opt2: '',
    opt3: '',
    correctId: 0,
    explanation: '',
  });

  const loadQuiz = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest(
        `/api/admin/quiz?category=${encodeURIComponent(category)}&q=${encodeURIComponent(search)}`
      );
      setData(res);
    } catch (err) {
      setMsg(err?.message || 'Unable to load quiz bank.');
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    loadQuiz();
  }, [loadQuiz]);

  const handleToggle = async (q) => {
    try {
      await apiRequest('/api/admin/quiz', {
        method: 'POST',
        body: { action: 'toggle', id: q.id, active: !q.active },
      });
      await loadQuiz();
    } catch (err) {
      setMsg(err?.message || 'Update failed.');
    }
  };

  const handleResolveReport = async (reportId) => {
    try {
      await apiRequest('/api/admin/quiz', {
        method: 'POST',
        body: { action: 'resolve_report', reportId },
      });
      await loadQuiz();
    } catch (err) {
      setMsg(err?.message || 'Resolve failed.');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setMsg('');
    try {
      await apiRequest('/api/admin/quiz', {
        method: 'POST',
        body: {
          action: 'upsert',
          id: form.id || undefined,
          category: form.category,
          difficulty: form.difficulty,
          text: form.text,
          options: [form.opt0, form.opt1, form.opt2, form.opt3],
          correctId: Number(form.correctId),
          explanation: form.explanation,
        },
      });
      setFormOpen(false);
      setMsg('Question saved cleanly.');
      await loadQuiz();
    } catch (err) {
      setMsg(err?.message || 'Unable to save question.');
    }
  };

  return (
    <section className="admin-section">
      <div className="admin-card">
        <div className="admin-drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>Brain Battle Quiz Bank</h2>
            <div className="admin-row-sub">Total questions: {data.totalCount} • Reports: {data.reports?.length || 0}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={() => {
                setForm({
                  id: '',
                  category: category || 'General Knowledge',
                  difficulty: 'easy',
                  text: '',
                  opt0: '',
                  opt1: '',
                  opt2: '',
                  opt3: '',
                  correctId: 0,
                  explanation: '',
                });
                setFormOpen(true);
              }}
            >
              <Plus size={14} /> Add Question
            </button>
            <button type="button" className="admin-icon-btn" onClick={loadQuiz} aria-label="Refresh quiz bank">
              <RefreshCw size={15} />
            </button>
          </div>
        </div>

        {msg && <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700 }}>{msg}</div>}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <select
            className="admin-input"
            style={{ flex: '1 1 160px' }}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All Categories</option>
            {(data.categories || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <div style={{ display: 'flex', gap: 6, flex: '1 1 180px' }}>
            <input
              className="admin-input"
              placeholder="Search ID or text..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="admin-icon-btn" onClick={loadQuiz}>
              <Search size={15} />
            </button>
          </div>
        </div>

        {formOpen && (
          <form onSubmit={handleSave} style={{ marginTop: 12, display: 'grid', gap: 8, padding: 10, border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>{form.id ? `Edit ${form.id}` : 'Add New Question'}</strong>
              <button type="button" className="admin-icon-btn" onClick={() => setFormOpen(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <select className="admin-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {(data.categories || []).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="admin-input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="moderate">Moderate</option>
              </select>
            </div>
            <input className="admin-input" required placeholder="Question text" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <input className="admin-input" required placeholder="Option 1" value={form.opt0} onChange={(e) => setForm({ ...form, opt0: e.target.value })} />
              <input className="admin-input" required placeholder="Option 2" value={form.opt1} onChange={(e) => setForm({ ...form, opt1: e.target.value })} />
              <input className="admin-input" required placeholder="Option 3" value={form.opt2} onChange={(e) => setForm({ ...form, opt2: e.target.value })} />
              <input className="admin-input" required placeholder="Option 4" value={form.opt3} onChange={(e) => setForm({ ...form, opt3: e.target.value })} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <select className="admin-input" value={form.correctId} onChange={(e) => setForm({ ...form, correctId: Number(e.target.value) })}>
                <option value={0}>Correct: Option 1</option>
                <option value={1}>Correct: Option 2</option>
                <option value={2}>Correct: Option 3</option>
                <option value={3}>Correct: Option 4</option>
              </select>
              <input className="admin-input" required placeholder="1-line explanation" value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-primary">Save Question</button>
          </form>
        )}

        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {loading ? (
            <div className="admin-row-sub">Loading questions...</div>
          ) : (
            (data.questions || []).map((q) => (
              <div key={q.id} style={{ padding: 10, borderRadius: 10, background: 'rgba(0,0,0,0.04)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 800 }}>
                    [{q.id}] {q.category} • {q.difficulty} • {q.active ? 'ACTIVE' : 'DISABLED'}
                  </div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>{q.text}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: 11, padding: '4px 8px', color: '#fff' }}
                    onClick={() => {
                      setForm({
                        id: q.id,
                        category: q.category,
                        difficulty: q.difficulty,
                        text: q.text,
                        opt0: q.options?.[0] || '',
                        opt1: q.options?.[1] || '',
                        opt2: q.options?.[2] || '',
                        opt3: q.options?.[3] || '',
                        correctId: q.correctId || 0,
                        explanation: q.explanation || '',
                      });
                      setFormOpen(true);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ fontSize: 11, padding: '4px 8px', color: '#fff' }}
                    onClick={() => handleToggle(q)}
                  >
                    {q.active ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {(data.reports || []).length > 0 && (
        <div className="admin-card" style={{ marginTop: 12 }}>
          <h3 style={{ margin: '0 0 8px' }}>Reported Questions</h3>
          {data.reports.map((r) => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
              <div>
                <strong>{r.question_id}</strong>: {r.reason} ({r.status})
              </div>
              {r.status === 'open' && (
                <button type="button" className="btn btn-primary" style={{ fontSize: 11, padding: '4px 8px' }} onClick={() => handleResolveReport(r.id)}>
                  <Check size={12} /> Resolve
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
