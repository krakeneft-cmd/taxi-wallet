import { useState, useEffect } from 'react';
import bridge from '@vkontakte/vk-bridge';

const KEY = 'taxi_tracker_v1';
const DEFAULT_GOAL = { amount: 100000, deadline: '2026-12-31' };

const categories = {
  fuel: { name: 'Бензин', emoji: '⛽', quick: [2000, 3000, 4000] },
  wash: { name: 'Мойка', emoji: '🚿', quick: [400, 600, 900] },
  repair: { name: 'Ремонт', emoji: '🔧', quick: [1500, 3000, 5000] },
  rent: { name: 'Аренда', emoji: '💰', quick: [2000, 3000] },
  commission: { name: 'Комиссия', emoji: '📋', quick: [500, 1000, 1500] },
  fine: { name: 'Штраф', emoji: '🚦', quick: [500, 1500, 3000] },
  other: { name: 'Другое', emoji: '🍔', quick: [300, 500, 1000] },
};
const earningQuick = [500, 1000, 3000, 5000];

// Даты считаем по местному времени: toISOString() даёт UTC и ночью сдвигает день.
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (date, n) => {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
};
const getWeekStart = (date) => {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  d.setHours(0, 0, 0, 0);
  return d;
};

const rub = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const total = (arr) => arr.reduce((a, x) => a + x.amount, 0);
const vk = (method, params) => bridge.send(method, params).catch(() => {});

const load = () => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) || {};
    return {
      earnings: d.earnings || [],
      expenses: d.expenses || [],
      goal: d.goal || DEFAULT_GOAL,
    };
  } catch {
    return { earnings: [], expenses: [], goal: DEFAULT_GOAL };
  }
};

const S = {
  app: { maxWidth: 480, margin: '0 auto', minHeight: '100dvh', padding: '0 12px calc(96px + env(safe-area-inset-bottom))' },
  card: { background: '#1c1c1e', borderRadius: 16, padding: 20, marginBottom: 12 },
  muted: { color: '#8e8e93', fontSize: 14 },
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  bigBtn: { width: '100%', padding: 22, fontSize: 18, fontWeight: 700, border: 'none', borderRadius: 16 },
  quickBtn: { flex: 1, minWidth: 90, padding: '18px 8px', background: '#2c2c2e', border: 'none', borderRadius: 12, color: '#fff', fontSize: 16, fontWeight: 600 },
  catBtn: (a) => ({ padding: '12px 4px', background: a ? '#ffd60a' : '#2c2c2e', border: 'none', borderRadius: 12, color: a ? '#000' : '#fff', fontSize: 12, fontWeight: 600, textAlign: 'center' }),
  input: { width: '100%', padding: 18, fontSize: 22, fontWeight: 700, background: '#2c2c2e', border: 'none', borderRadius: 12, color: '#fff' },
  tab: { flex: 1, padding: '12px 4px', background: 'transparent', border: 'none', color: '#8e8e93', fontSize: 12, fontWeight: 600 },
};

function Progress({ value }) {
  return (
    <div style={{ height: 12, background: '#2c2c2e', borderRadius: 6, overflow: 'hidden', margin: '12px 0 8px' }}>
      <div style={{ width: `${value}%`, height: '100%', background: '#30d158', transition: 'width .4s' }} />
    </div>
  );
}

export default function App() {
  const [initial] = useState(load);
  const [earnings, setEarnings] = useState(initial.earnings);
  const [expenses, setExpenses] = useState(initial.expenses);
  const [goal, setGoal] = useState(initial.goal);
  const [modal, setModal] = useState(null);
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('fuel');
  const [tab, setTab] = useState('home');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [goalAmount, setGoalAmount] = useState(String(initial.goal.amount));
  const [goalDeadline, setGoalDeadline] = useState(initial.goal.deadline);
  const [saved, setSaved] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => { vk('VKWebAppInit'); }, []);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ earnings, expenses, goal }));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [earnings, expenses, goal]);

  const now = new Date();
  const today = ymd(now);
  const between = (arr, from, to) => arr.filter((x) => x.date >= from && x.date <= to);

  const todayE = total(between(earnings, today, today));
  const todayX = total(between(expenses, today, today));

  const ws = getWeekStart(now);
  const weekFrom = ymd(ws);
  const weekTo = ymd(addDays(ws, 6));
  const weekEarnings = between(earnings, weekFrom, weekTo);
  const weekE = total(weekEarnings);
  const weekX = total(between(expenses, weekFrom, weekTo));
  const weekNet = weekE - weekX;
  const weekShifts = new Set(weekEarnings.map((e) => e.date)).size;

  const lastFrom = ymd(addDays(ws, -7));
  const lastTo = ymd(addDays(ws, -1));
  const lastE = between(earnings, lastFrom, lastTo);
  const lastX = between(expenses, lastFrom, lastTo);
  const lastWeekNet = total(lastE) - total(lastX);
  const diff = weekNet - lastWeekNet;

  let compare = 'За прошлую неделю записей нет';
  if (lastE.length || lastX.length) {
    const change = lastWeekNet > 0 ? `${Math.abs(Math.round((diff / lastWeekNet) * 100))}%` : rub(Math.abs(diff));
    compare = `${diff >= 0 ? '▲' : '▼'} ${change} к прошлой неделе`;
  }

  const monthFrom = `${today.slice(0, 7)}-01`;
  const monthNet = total(between(earnings, monthFrom, today)) - total(between(expenses, monthFrom, today));
  const prog = goal.amount > 0 ? Math.max(0, Math.min(100, (monthNet / goal.amount) * 100)) : 0;
  const remain = Math.max(0, goal.amount - monthNet);
  const daysLeft = Math.round((parseYmd(goal.deadline) - parseYmd(today)) / 86400000) + 1;

  const close = () => { setModal(null); setAmount(''); setCat('fuel'); };

  const add = (raw) => {
    const a = Math.round(Number(String(raw).replace(',', '.')));
    if (!Number.isFinite(a) || a <= 0) return;
    const entry = {
      id: Date.now(),
      date: ymd(new Date()),
      amount: a,
      time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    };
    if (modal === 'earning') {
      setEarnings([entry, ...earnings]);
      vk('VKWebAppTapticNotificationOccurred', { type: 'success' });
    } else {
      setExpenses([{ ...entry, category: cat }, ...expenses]);
      vk('VKWebAppTapticNotificationOccurred', { type: 'warning' });
    }
    close();
  };

  const del = (id, type) =>
    type === 'earning'
      ? setEarnings(earnings.filter((e) => e.id !== id))
      : setExpenses(expenses.filter((e) => e.id !== id));

  const saveGoal = (event) => {
    event.preventDefault();
    const a = Math.round(Number(goalAmount.replace(',', '.')));
    if (!Number.isFinite(a) || a <= 0 || !goalDeadline) return;
    setGoal({ amount: a, deadline: goalDeadline });
    setSaved(true);
  };

  const all = [
    ...earnings.map((e) => ({ ...e, type: 'earning' })),
    ...expenses.map((e) => ({ ...e, type: 'expense' })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const renderItem = (x) => {
    const income = x.type === 'earning';
    const c = income ? { name: 'Доход', emoji: '🚕' } : categories[x.category] || categories.other;
    const key = `${x.type}-${x.id}`;
    return (
      <div key={key} style={{ ...S.row, ...S.card, padding: '12px 14px', marginBottom: 8 }}>
        <span style={{ fontSize: 22 }}>{c.emoji}</span>
        <div style={{ flex: 1 }}>
          <p style={{ fontWeight: 600 }}>{c.name}</p>
          <p style={S.muted}>{x.time}</p>
        </div>
        <b style={{ color: income ? '#30d158' : '#ff453a' }}>{income ? '+' : '−'}{rub(x.amount)}</b>
        {pendingDelete === key ? (
          <button style={{ ...S.quickBtn, flex: 'none', minWidth: 0, padding: '12px 10px', background: '#ff453a', fontSize: 13 }} onClick={() => del(x.id, x.type)}>Удалить?</button>
        ) : (
          <button aria-label="Удалить запись" style={{ width: 44, height: 44, background: '#2c2c2e', border: 'none', borderRadius: 12, color: '#8e8e93', fontSize: 18 }} onClick={() => setPendingDelete(key)}>✕</button>
        )}
      </div>
    );
  };

  const todayItems = all.filter((x) => x.date === today);

  return (
    <div style={S.app}>
      <header style={{ padding: '20px 8px 14px' }}>
        <h1 style={{ fontSize: 24 }}>🚕 Такси-Кошелёк</h1>
        <p style={S.muted}>{now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </header>

      {storageError && (
        <p role="alert" style={{ ...S.card, color: '#ff453a' }}>Не удаётся сохранить данные на этом устройстве. После закрытия записи пропадут.</p>
      )}

      {tab === 'home' && (
        <>
          <div style={{ ...S.card, background: 'linear-gradient(135deg,#ffd60a,#ff9500)', color: '#000' }}>
            <p style={{ fontSize: 13, opacity: 0.8 }}>Сегодня чистыми</p>
            <h2 style={{ fontSize: 40, fontWeight: 800 }}>{rub(todayE - todayX)}</h2>
            <p style={{ fontSize: 14 }}>Доход {rub(todayE)} · Расход {rub(todayX)}</p>
          </div>

          <button style={{ ...S.bigBtn, background: '#30d158', color: '#000', marginBottom: 12 }} onClick={() => setModal('earning')}>+ Доход</button>
          <button style={{ ...S.bigBtn, background: '#ff453a', color: '#fff', marginBottom: 12 }} onClick={() => setModal('expense')}>− Расход</button>

          <div style={S.card}>
            <p style={S.muted}>Эта неделя</p>
            <h2 style={{ fontSize: 30 }}>{rub(weekNet)}</h2>
            <p style={{ fontSize: 14, color: !lastE.length && !lastX.length ? '#8e8e93' : diff >= 0 ? '#30d158' : '#ff453a' }}>{compare}</p>
            <p style={{ ...S.muted, marginTop: 8 }}>Доход {rub(weekE)} · Расход {rub(weekX)} · Смен: {weekShifts}</p>
          </div>

          <div style={S.card}>
            <div style={S.row}><p style={S.muted}>Цель на месяц</p><b>{Math.floor(prog)}%</b></div>
            <Progress value={prog} />
            <p style={S.muted}>{rub(monthNet)} из {rub(goal.amount)}</p>
          </div>

          {todayItems.length > 0 && (
            <>
              <h3 style={{ margin: '20px 8px 10px' }}>Записи за сегодня</h3>
              {todayItems.map(renderItem)}
            </>
          )}
        </>
      )}

      {tab === 'history' && (
        all.length === 0 ? (
          <p style={{ ...S.card, ...S.muted, textAlign: 'center' }}>Записей пока нет. Добавьте первый доход на главном экране.</p>
        ) : (
          all.map((x, i) => (
            <div key={`${x.type}-${x.id}`}>
              {x.date !== all[i - 1]?.date && (
                <h3 style={{ margin: '16px 8px 10px', fontSize: 15 }}>
                  {parseYmd(x.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
                </h3>
              )}
              {renderItem(x)}
            </div>
          ))
        )
      )}

      {tab === 'goal' && (
        <>
          <div style={S.card}>
            <p style={S.muted}>Заработано чистыми за месяц</p>
            <h2 style={{ fontSize: 34 }}>{rub(monthNet)}</h2>
            <Progress value={prog} />
            <p style={S.muted}>Осталось {rub(remain)} из {rub(goal.amount)}</p>
            <p style={{ marginTop: 12, fontWeight: 600 }}>
              {remain === 0
                ? 'Цель достигнута 🎉'
                : daysLeft > 0
                  ? `Дней до срока: ${daysLeft}. Нужно по ${rub(Math.ceil(remain / daysLeft))} в день`
                  : 'Срок прошёл. Поставьте новый.'}
            </p>
          </div>
          <form style={S.card} onSubmit={saveGoal}>
            <label style={S.muted} htmlFor="goal-amount">Сумма цели, ₽</label>
            <input id="goal-amount" style={{ ...S.input, margin: '6px 0 14px' }} inputMode="numeric" value={goalAmount} onChange={(e) => { setGoalAmount(e.target.value); setSaved(false); }} />
            <label style={S.muted} htmlFor="goal-date">Срок</label>
            <input id="goal-date" type="date" style={{ ...S.input, margin: '6px 0 14px' }} value={goalDeadline} onChange={(e) => { setGoalDeadline(e.target.value); setSaved(false); }} />
            <button style={{ ...S.bigBtn, background: '#ffd60a', color: '#000' }}>{saved ? 'Сохранено ✓' : 'Сохранить цель'}</button>
          </form>
        </>
      )}

      {modal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 10 }} onClick={close}>
          <div role="dialog" aria-modal="true" style={{ width: '100%', maxWidth: 480, maxHeight: '92dvh', overflowY: 'auto', background: '#1c1c1e', borderRadius: '24px 24px 0 0', padding: '20px 16px calc(20px + env(safe-area-inset-bottom))' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ ...S.row, marginBottom: 14 }}>
              <h2 style={{ fontSize: 20 }}>{modal === 'earning' ? 'Новый доход' : 'Новый расход'}</h2>
              <button aria-label="Закрыть" style={{ width: 44, height: 44, background: '#2c2c2e', border: 'none', borderRadius: 22, color: '#fff', fontSize: 18 }} onClick={close}>✕</button>
            </div>

            {modal === 'expense' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 14 }}>
                {Object.entries(categories).map(([k, c]) => (
                  <button key={k} aria-pressed={cat === k} style={S.catBtn(cat === k)} onClick={() => setCat(k)}>
                    <div style={{ fontSize: 22 }}>{c.emoji}</div>{c.name}
                  </button>
                ))}
              </div>
            )}

            <p style={{ ...S.muted, marginBottom: 8 }}>Нажмите сумму, и она сразу запишется</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {(modal === 'earning' ? earningQuick : categories[cat].quick).map((q) => (
                <button key={q} style={S.quickBtn} onClick={() => add(q)}>{rub(q)}</button>
              ))}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); add(amount); }}>
              <input aria-label="Другая сумма" placeholder="Другая сумма" inputMode="numeric" style={{ ...S.input, marginBottom: 12 }} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <button style={{ ...S.bigBtn, background: '#ffd60a', color: '#000' }}>Добавить</button>
            </form>
          </div>
        </div>
      )}

      <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: '#1c1c1e', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div style={{ display: 'flex', maxWidth: 480, margin: '0 auto' }}>
          {[['home', '🏠', 'Главная'], ['history', '📒', 'История'], ['goal', '🎯', 'Цель']].map(([id, emoji, name]) => (
            <button key={id} style={{ ...S.tab, color: tab === id ? '#ffd60a' : '#8e8e93' }} onClick={() => { setTab(id); setPendingDelete(null); setSaved(false); }}>
              <div style={{ fontSize: 22 }}>{emoji}</div>{name}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
