import React, { useEffect, useMemo, useState } from "react";

// Bench Progress Tracker (single-file React app)
// - Tracks a 3-day bench plan (Heavy/Light/Medium)
// - Lets you log sets/reps/weight + notes
// - Auto-suggests next week's weights based on completion
// - Stores everything locally (localStorage)

const STORAGE_KEY = "bench_progress_tracker_v1";

function roundToNearest2_5(lb) {
  return Math.round(lb / 2.5) * 2.5;
}

function formatDateInput(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function todayStr() {
  return formatDateInput(new Date());
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return formatDateInput(d);
}

function defaultPlan() {
  // weights here are "on the bar" (plates) per your phrasing.
  // Total lifted = barWeight + onBarWeight.
  return {
    barWeight: 30,
    microLoadEnabled: false,
    startWeekDate: todayStr(),
    week: 1,
    targets: {
      heavy: { sets: 3, reps: 5, onBar: 50 },
      light: { sets: 3, reps: 8, onBar: 40 },
      medium: { sets: 4, reps: 6, onBar: 45 },
    },
  };
}

function computeNextTargets(currentTargets, microLoadEnabled) {
  const step = microLoadEnabled ? 2.5 : 5; // total jump in lbs
  const next = JSON.parse(JSON.stringify(currentTargets));
  next.heavy.onBar = roundToNearest2_5(currentTargets.heavy.onBar + step);
  next.medium.onBar = roundToNearest2_5(currentTargets.medium.onBar + step);
  next.light.onBar = roundToNearest2_5(currentTargets.light.onBar + step);
  return next;
}

function dayLabel(dayType) {
  if (dayType === "heavy") return "Workout A — Heavy";
  if (dayType === "light") return "Workout B — Light";
  return "Workout C — Medium";
}

function badgeClass(status) {
  switch (status) {
    case "completed":
      return "badge badge-green";
    case "partial":
      return "badge badge-yellow";
    case "missed":
      return "badge badge-red";
    default:
      return "badge badge-gray";
  }
}

function calcStatus(entry, target) {
  if (!entry) return "planned";
  const hasAny = entry.sets.some((s) => s.reps > 0);
  if (!hasAny) return "planned";
  const completedAll = entry.sets.every(
    (s) => s.reps >= target.reps && s.onBar >= target.onBar
  );
  return completedAll ? "completed" : "partial";
}

function totalWeight(barWeight, onBar) {
  return barWeight + onBar;
}

export default function App() {
  const [data, setData] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { plan: defaultPlan(), logs: [] };
      return JSON.parse(raw);
    } catch {
      return { plan: defaultPlan(), logs: [] };
    }
  });

  const { plan, logs } = data;

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const weekDates = useMemo(() => {
    const start = plan.startWeekDate; // anchor date
    return {
      heavy: start,
      light: addDays(start, 2),
      medium: addDays(start, 4),
    };
  }, [plan.startWeekDate]);

  const currentWeekKey = useMemo(() => {
    return `week_${plan.week}_${plan.startWeekDate}`;
  }, [plan.week, plan.startWeekDate]);

  const currentWeekLogs = useMemo(() => {
    const map = new Map();
    logs
      .filter((l) => l.weekKey === currentWeekKey)
      .forEach((l) => map.set(l.dayType, l));
    return map;
  }, [logs, currentWeekKey]);

  const [selectedDay, setSelectedDay] = useState("heavy");

  const target = plan.targets[selectedDay];

  const [entry, setEntry] = useState(() => {
    const ex = currentWeekLogs.get(selectedDay);
    return (
      ex || {
        weekKey: currentWeekKey,
        dayType: selectedDay,
        date: weekDates[selectedDay],
        sets: Array.from({ length: target.sets }, () => ({
          onBar: target.onBar,
          reps: 0,
        })),
        notes: "",
      }
    );
  });

  useEffect(() => {
    const t = plan.targets[selectedDay];
    const ex = currentWeekLogs.get(selectedDay);
    setEntry(
      ex || {
        weekKey: currentWeekKey,
        dayType: selectedDay,
        date: weekDates[selectedDay],
        sets: Array.from({ length: t.sets }, () => ({
          onBar: t.onBar,
          reps: 0,
        })),
        notes: "",
      }
    );
  }, [selectedDay, currentWeekKey, weekDates, plan.targets, currentWeekLogs]);

  const weekSummary = useMemo(() => {
    const heavyStatus = calcStatus(
      currentWeekLogs.get("heavy"),
      plan.targets.heavy
    );
    const lightStatus = calcStatus(
      currentWeekLogs.get("light"),
      plan.targets.light
    );
    const mediumStatus = calcStatus(
      currentWeekLogs.get("medium"),
      plan.targets.medium
    );

    const completedCount = [heavyStatus, lightStatus, mediumStatus].filter(
      (s) => s === "completed"
    ).length;

    return { heavyStatus, lightStatus, mediumStatus, completedCount };
  }, [currentWeekLogs, plan.targets]);

  function saveEntry() {
    setData((prev) => {
      const nextLogs = prev.logs.filter(
        (l) => !(l.weekKey === entry.weekKey && l.dayType === entry.dayType)
      );
      nextLogs.push(entry);
      nextLogs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      return { ...prev, logs: nextLogs };
    });
  }

  function resetAll() {
    if (!confirm("Reset all saved data? This cannot be undone.")) return;
    localStorage.removeItem(STORAGE_KEY);
    setData({ plan: defaultPlan(), logs: [] });
  }

  function endWeekAndAdvance() {
    const heavyEntry = currentWeekLogs.get("heavy");
    const heavyDone = calcStatus(heavyEntry, plan.targets.heavy) === "completed";

    setData((prev) => {
      const nextPlan = { ...prev.plan };
      nextPlan.week = prev.plan.week + 1;
      nextPlan.startWeekDate = addDays(prev.plan.startWeekDate, 7);

      if (heavyDone) {
        nextPlan.targets = computeNextTargets(
          prev.plan.targets,
          prev.plan.microLoadEnabled
        );
      }

      return { ...prev, plan: nextPlan };
    });
  }

  const history = useMemo(() => {
    const heavyLogs = logs
      .filter((l) => l.dayType === "heavy")
      .map((l) => {
        const bestSet = l.sets.reduce((best, s) => {
          if (!best) return s;
          if (s.onBar > best.onBar) return s;
          if (s.onBar === best.onBar && s.reps > best.reps) return s;
          return best;
        }, null);
        const onBar = bestSet?.onBar ?? 0;
        const reps = bestSet?.reps ?? 0;
        return {
          date: l.date,
          onBar,
          total: totalWeight(plan.barWeight, onBar),
          reps,
          note: l.notes || "",
        };
      })
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    return heavyLogs;
  }, [logs, plan.barWeight]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bench-progress.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (file) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed?.plan || !parsed?.logs) {
      alert("That file doesn't look like a valid export.");
      return;
    }
    setData(parsed);
  };

  return (
    <div className="page">
      <div className="container">
        <header className="header">
          <div>
            <h1>Bench Progress Tracker</h1>
            <p className="muted">
              3-day plan (Heavy / Light / Medium). Tracks “weight on the bar” and
              gives next-week suggestions.
            </p>
          </div>

          <div className="row">
            <button onClick={exportJson}>Export</button>

            <label className="fileBtn">
              Import
              <input
                type="file"
                accept="application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importJson(f);
                  e.target.value = "";
                }}
              />
            </label>

            <button onClick={resetAll}>Reset</button>
          </div>
        </header>

        <div className="grid">
          <div className="card">
            <h2>Plan settings</h2>

            <div className="twoCol">
              <label>
                <div className="muted small">Bar weight (lbs)</div>
                <input
                  type="number"
                  value={plan.barWeight}
                  min={0}
                  step={1}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      plan: { ...prev.plan, barWeight: Number(e.target.value) },
                    }))
                  }
                />
              </label>

              <label>
                <div className="muted small">Week start date</div>
                <input
                  type="date"
                  value={plan.startWeekDate}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      plan: { ...prev.plan, startWeekDate: e.target.value },
                    }))
                  }
                />
              </label>
            </div>

            <div className="rowBetween">
              <div>
                <div className="small strong">Micro-loading</div>
                <div className="muted small">
                  Use smaller jumps (2.5 lbs total) when plates allow.
                </div>
              </div>
              <input
                type="checkbox"
                checked={plan.microLoadEnabled}
                onChange={(e) =>
                  setData((prev) => ({
                    ...prev,
                    plan: { ...prev.plan, microLoadEnabled: e.target.checked },
                  }))
                }
              />
            </div>

            <div className="subcard">
              <div className="small strong">Current week</div>
              <div className="muted">
                Week <b>{plan.week}</b> ({plan.startWeekDate} to{" "}
                {addDays(plan.startWeekDate, 6)})
              </div>

              <div className="threeCol">
                <div className="mini">
                  <div className="muted small">Heavy</div>
                  <div className="strong">
                    {plan.targets.heavy.sets}×{plan.targets.heavy.reps} @{" "}
                    {plan.targets.heavy.onBar}
                  </div>
                  <div className={badgeClass(weekSummary.heavyStatus)}>
                    {weekSummary.heavyStatus}
                  </div>
                </div>

                <div className="mini">
                  <div className="muted small">Light</div>
                  <div className="strong">
                    {plan.targets.light.sets}×{plan.targets.light.reps} @{" "}
                    {plan.targets.light.onBar}
                  </div>
                  <div className={badgeClass(weekSummary.lightStatus)}>
                    {weekSummary.lightStatus}
                  </div>
                </div>

                <div className="mini">
                  <div className="muted small">Medium</div>
                  <div className="strong">
                    {plan.targets.medium.sets}×{plan.targets.medium.reps} @{" "}
                    {plan.targets.medium.onBar}
                  </div>
                  <div className={badgeClass(weekSummary.mediumStatus)}>
                    {weekSummary.mediumStatus}
                  </div>
                </div>
              </div>

              <button className="primary" onClick={endWeekAndAdvance}>
                Close week & move to next
              </button>

              <div className="muted small">
                Rule: if Heavy day is completed, targets go up; otherwise they
                stay the same.
              </div>
            </div>
          </div>

          <div className="card">
            <div className="rowBetween">
              <h2>Log a workout</h2>

              <div className="row">
                {["heavy", "light", "medium"].map((d) => (
                  <button
                    key={d}
                    className={selectedDay === d ? "tab active" : "tab"}
                    onClick={() => setSelectedDay(d)}
                  >
                    {d[0].toUpperCase() + d.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="subcard">
              <div className="muted small">Workout</div>
              <div className="strong">{dayLabel(selectedDay)}</div>
              <div className="muted">
                Target: {target.sets}×{target.reps} @ {target.onBar} lbs on bar
              </div>
              <div className="muted">
                Total: {totalWeight(plan.barWeight, target.onBar)} lbs
              </div>
              <div className={badgeClass(calcStatus(entry, target))}>
                {calcStatus(entry, target)}
              </div>
            </div>

            <label>
              <div className="muted small">Date</div>
              <input
                type="date"
                value={entry.date}
                onChange={(e) =>
                  setEntry((prev) => ({ ...prev, date: e.target.value }))
                }
              />
            </label>

            <h3>Bench sets</h3>
            <table className="table">
              <thead>
                <tr>
                  <th>Set</th>
                  <th>Weight on bar</th>
                  <th>Reps</th>
                  <th>Total lifted</th>
                </tr>
              </thead>
              <tbody>
                {entry.sets.map((s, idx) => (
                  <tr key={idx}>
                    <td>{idx + 1}</td>
                    <td>
                      <input
                        type="number"
                        step={2.5}
                        min={0}
                        value={s.onBar}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setEntry((prev) => {
                            const next = { ...prev, sets: [...prev.sets] };
                            next.sets[idx] = { ...next.sets[idx], onBar: v };
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step={1}
                        min={0}
                        value={s.reps}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setEntry((prev) => {
                            const next = { ...prev, sets: [...prev.sets] };
                            next.sets[idx] = { ...next.sets[idx], reps: v };
                            return next;
                          });
                        }}
                      />
                    </td>
                    <td>{totalWeight(plan.barWeight, s.onBar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <button
              onClick={() =>
                setEntry((prev) => ({
                  ...prev,
                  sets: [...prev.sets, { onBar: target.onBar, reps: 0 }],
                }))
              }
            >
              + Add set
            </button>

            <h3>Notes</h3>
            <textarea
              value={entry.notes}
              onChange={(e) =>
                setEntry((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Form cues, how it felt, sleep, etc."
            />

            <div className="rowBetween">
              <button className="primary" onClick={saveEntry}>
                Save workout
              </button>
              <div className="muted small">
                Saved locally in this browser (no account needed).
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="rowBetween">
            <h2>Progress history (Heavy day)</h2>
            <div className="muted">Shows best set each Heavy workout.</div>
          </div>

          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Weight on bar</th>
                <th>Total lifted</th>
                <th>Reps</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    No Heavy workouts logged yet.
                  </td>
                </tr>
              ) : (
                history
                  .slice()
                  .reverse()
                  .map((h, idx) => (
                    <tr key={idx}>
                      <td>{h.date}</td>
                      <td>{h.onBar}</td>
                      <td>{h.total}</td>
                      <td>{h.reps}</td>
                      <td className="muted">{h.note}</td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>

          <div className="muted small">
            Safety note: for a teen lifter, prioritize form, controlled reps, and
            a spotter.
          </div>
        </div>
      </div>
    </div>
  );
}