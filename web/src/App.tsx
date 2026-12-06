import { useEffect, useMemo, useState } from "react";
import { QUOTES, fmtBps, fmtUsd, wait, type AppPage, type EventItem, type Quote, type Scenario, type Status } from "./types";

export function App() {
  const [page, setPage] = useState<"landing" | AppPage>("landing");
  const [account, setAccount] = useState("");
  const [selected, setSelected] = useState<Quote>(QUOTES[0]);
  const [status, setStatus] = useState<Status>("idle");
  const [scenario, setScenario] = useState<Scenario>("happy");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [price, setPrice] = useState(1.0);
  const [busy, setBusy] = useState("");

  const collateral = 1000;
  const debt = 700;
  const hfBps = Math.floor(((collateral * price * 0.98) / debt) * 10000);
  const canBuy = hfBps >= 14000;
  const selectedOk = selected.buyable && canBuy;

  useEffect(() => {
    setPrice(1.0);
    setStatus("idle");
    setEvents([]);
    setBusy("");
  }, [scenario]);

  function log(msg: string, tone: EventItem["tone"] = "info") {
    setEvents((e) => [{ t: new Date().toLocaleTimeString(), msg, tone }, ...e].slice(0, 20));
  }

  async function connect() {
    const eth = (window as any).ethereum;
    if (!eth) {
      setAccount("preview-wallet");
      log("No wallet detected. Preview mode enabled.", "warn");
      setPage("market");
      return;
    }
    try {
      const accounts = await eth.request({ method: "eth_requestAccounts" });
      const addr = accounts?.[0] ?? "";
      setAccount(addr);
      log(`Wallet connected: ${short(addr)}`, "ok");
      setPage("market");
    } catch {
      setAccount("");
    }
  }

  function enterPreview() {
    if (!account) setAccount("preview-wallet");
    log("Preview opened.", "info");
    setPage("market");
  }

  function reset() {
    setStatus("idle");
    setPrice(1.0);
    setEvents([]);
    setBusy("");
    log("Preview reset.", "info");
  }

  async function stepCreatePending() {
    if (!selectedOk) return;
    setBusy("Creating pending policy...");
    await wait(350);
    setStatus("pending");
    log(`Protection request created for ${selected.guardian} • reserve locked • guardian bond locked`, "info");
    log(`Quote confirmed • premium ${fmtUsd(selected.premiumUsdc)} • coverage ${fmtBps(selected.coverageDropBps)} • cap ${selected.advanceCapUsdc} USDC`, "info");
    setBusy("");
  }
  async function stepActivate() {
    if (status !== "pending") return;
    setBusy("Verifying payment...");
    await wait(450);
    setStatus("active");
    log(`Payment verified • ${fmtUsd(selected.premiumUsdc)} USDC premium received`, "ok");
    log(`Protection active • 7 day term • guardian deadline ${selected.deadlineSec}s`, "ok");
    setBusy("");
  }
  async function stepDanger() {
    if (status !== "active") return;
    setBusy("Detecting price drop...");
    setPrice(0.75);
    await wait(450);
    setStatus("danger");
    log(`Price update $1.00 -> $0.75 • Health factor 1.40 -> 1.05`, "warn");
    log(`Danger detected • ${fmtBps(selected.coverageDropBps)} drop in coverage • rescue deadline started`, "warn");
    setBusy("");
  }
  async function stepResolve() {
    if (status !== "danger") return;
    if (scenario === "slash") {
      setBusy("Deadline passed, slashing...");
      await wait(550);
      setStatus("slashed");
      log(`NO_RESCUE before deadline • HF still < 1.10 • inCoverage=true`, "bad");
      log(`Guardian slashed • ${selected.bondUsdc} USDC bond transferred to you`, "bad");
    } else {
      setBusy("Guardian executing rescue...");
      await wait(550);
      setStatus("rescued");
      log(`Rescue executed • 90 USDC repaid (60 reserve + 30 guardian advance)`, "ok");
      log(`HF 1.05 -> 1.20 • unused bond returned • policy ended`, "ok");
    }
    setBusy("");
  }

  const ledger = useMemo(() => {
    const realPremium = status === "idle" ? 0 : selected.premiumUsdc;
    const rescued = status === "rescued";
    const slashed = status === "slashed";
    return {
      real: [
        { label: "Premium paid", value: realPremium, note: "USDC" },
        { label: "Data feed cost", value: rescued || slashed ? -5 : 0, note: "USDC" },
        { label: "Net realized", value: rescued ? +(selected.premiumUsdc - 5 - 4).toFixed(2) : 0, note: "USDC" },
      ],
      mock: [
        { label: "Reserve locked", value: status === "idle" ? 0 : 60, note: "USDC" },
        { label: "Guardian advance used", value: rescued ? 30 : 0, note: "USDC" },
        { label: "Bond outcome", value: rescued ? 25 : slashed ? -selected.bondUsdc : status === "idle" ? 0 : selected.bondUsdc, note: rescued ? "returned" : slashed ? "to you" : "locked" },
      ],
    };
  }, [status, selected]);

  if (page === "landing") {
    return <Landing onConnect={connect} onDemo={enterPreview} />;
  }

  return (
    <div className="app">
      <style>{css}</style>
      <aside className="sidebar">
        <div className="brand" onClick={() => setPage("market")}>
          <div className="brand-mark">SS</div>
          <div>
            <div className="brand-name">Staked Sentinel</div>
            <div className="brand-sub">Liquidation protection</div>
          </div>
        </div>
        <nav className="nav">
          <NavBtn label="Market" sub="Choose guardian" active={page==="market"} onClick={() => setPage("market")} n={1} />
          <NavBtn label="Lifecycle" sub="Create → rescue" active={page==="lifecycle"} onClick={() => setPage("lifecycle")} n={2} />
          <NavBtn label="Outcome" sub="Protected vs not" active={page==="outcome"} onClick={() => setPage("outcome")} n={3} />
          <NavBtn label="Activity" sub="Events and balances" active={page==="audit"} onClick={() => setPage("audit")} n={4} />
        </nav>
        <div className="side-card">
          <div className="side-label">Connected</div>
          <div className="side-value">{account ? short(account) : "—"}</div>
          <div className="side-muted">{account === "preview-wallet" ? "Preview mode" : account ? "Connected wallet" : ""}</div>
        </div>
        <div className="side-card">
          <div className="side-label">Policy status</div>
          <div className={`status-pill`} data-s={status}>{status}</div>
          <button className="btn btn-ghost small" style={{marginTop:10,width:"100%"}} onClick={reset}>Reset preview</button>
        </div>
        <div className="side-foot">Your premium and position balances are tracked separately for clarity.</div>
      </aside>

      <main className="main">
        <header className="page-top">
          <div>
            <div className="eyebrow">Personal protection market</div>
            <h1 className="page-title">{pageTitle(page)}</h1>
            <p className="page-sub">{pageSub(page)}</p>
          </div>
          <div className="top-right">
            <div className="mini-stat"><span>HF</span><strong className={hfBps < 11000 ? "red" : hfBps < 14000 ? "amber" : "green"}>{(hfBps/10000).toFixed(2)}</strong></div>
            <div className="mini-stat"><span>Price</span><strong>${price.toFixed(2)}</strong></div>
            <div className="mini-stat"><span>Guardian</span><strong>{selected.guardian}</strong></div>
          </div>
        </header>

        {page === "market" && (
          <MarketPage
            selected={selected} setSelected={setSelected}
            scenario={scenario} setScenario={setScenario}
            hfBps={hfBps} canBuy={canBuy} collateral={collateral} debt={debt} price={price}
            onNext={() => setPage("lifecycle")}
          />
        )}
        {page === "lifecycle" && (
          <LifecyclePage
            selected={selected} status={status} scenario={scenario} busy={busy} selectedOk={selectedOk}
            onCreate={stepCreatePending} onActivate={stepActivate} onDanger={stepDanger} onResolve={stepResolve}
            onBack={() => setPage("market")} onNext={() => setPage("outcome")}
          />
        )}
        {page === "outcome" && (
          <OutcomePage status={status} scenario={scenario} onNext={() => setPage("audit")} onBack={() => setPage("lifecycle")} />
        )}
        {page === "audit" && (
          <AuditPage ledger={ledger} events={events} onBack={() => setPage("outcome")} />
        )}
      </main>
    </div>
  );
}

function Landing({ onConnect, onDemo }: { onConnect: () => void; onDemo: () => void }) {
  return (
    <div className="landing">
      <style>{css}</style>
      <div className="landing-nav">
        <div className="brand">
          <div className="brand-mark">SS</div>
          <div>
            <div className="brand-name">Staked Sentinel</div>
            <div className="brand-sub">Agentic liquidation protection</div>
          </div>
        </div>
        <div className="landing-nav-right">
          <span className="net-badge">Live preview</span>
          <button className="btn btn-ghost" onClick={onDemo}>View preview</button>
        </div>
      </div>

      <div className="hero">
        <div className="hero-copy">
          <div className="eyebrow">The first liquidation protection market</div>
          <h1 className="hero-title">Cut liquidation risk.<br /><span className="grad">Keep the upside.</span></h1>
          <p className="hero-sub">
            Buy fixed-premium protection from competing guardians. They stake collateral,
            monitor health factor, rescue before liquidation, or get slashed.
          </p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={onConnect}>Connect wallet</button>
            <button className="btn btn-ghost" onClick={onDemo}>Explore preview</button>
          </div>
          <div className="hero-note">Connect your wallet to enter the app and manage your protection.</div>
        </div>
        <div className="hero-visual">
          <div className="visual-card">
            <div className="visual-top">
              <span className="visual-label">Live position</span>
              <span className="pill pill-good">HF 1.40</span>
            </div>
            <div className="visual-hf">
              <div className="visual-hf-num">1.40</div>
              <div className="visual-hf-label">Health Factor</div>
            </div>
            <div className="visual-bar"><div className="visual-bar-fill" style={{width:"70%"}} /></div>
            <div className="visual-rows">
              <div><span>Collateral</span><strong>1,000 USDC</strong></div>
              <div><span>Debt</span><strong>700 USDC</strong></div>
              <div><span>Protection</span><strong className="green">G1 selected</strong></div>
              <div><span>Premium</span><strong>$27 USDC</strong></div>
            </div>
          </div>
        </div>
      </div>

      <div className="landing-grid">
        <Feature icon="01" title="Competing guardians" text="Guardians quote premiums from risk signals. You pick the best price, coverage, and stake." />
        <Feature icon="02" title="Automatic rules" text="Protection rules enforce health-factor limits, caps, and deadlines automatically." />
        <Feature icon="03" title="Rescue or slash" text="A guardian who rescues on time earns the premium. Miss the deadline and their bond is slashed." />
        <Feature icon="04" title="Clear activity trail" text="See quotes, payments, danger alerts, rescues, and slashes in one place." />
      </div>

      <div className="landing-flow">
        <div className="flow-step"><div className="flow-n">1</div><div><strong>Connect</strong><span>Connect your wallet</span></div></div>
        <div className="flow-line" />
        <div className="flow-step"><div className="flow-n">2</div><div><strong>Choose</strong><span>Pick a guardian quote</span></div></div>
        <div className="flow-line" />
        <div className="flow-step"><div className="flow-n">3</div><div><strong>Protect</strong><span>Pay premium, activate policy</span></div></div>
        <div className="flow-line" />
        <div className="flow-step"><div className="flow-n">4</div><div><strong>Resolve</strong><span>Rescue or slash settles it</span></div></div>
      </div>
    </div>
  );
}

function Feature({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <div className="feature">
      <div className="feature-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  );
}

function NavBtn({ label, sub, active, onClick, n }: { label: string; sub: string; active: boolean; onClick: () => void; n: number }) {
  return (
    <button className={`nav-btn ${active ? "active" : ""}`} onClick={onClick}>
      <span className="nav-n">{n}</span>
      <span className="nav-text"><strong>{label}</strong><small>{sub}</small></span>
    </button>
  );
}

function MarketPage({
  selected, setSelected, scenario, setScenario, hfBps, canBuy, collateral, debt, price, onNext,
}: {
  selected: Quote; setSelected: (q: Quote) => void;
  scenario: Scenario; setScenario: (s: Scenario) => void;
  hfBps: number; canBuy: boolean; collateral: number; debt: number; price: number; onNext: () => void;
}) {
  return (
    <div className="page">
      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Position</div><h2>Your position</h2></div>
            <span className={`pill ${canBuy ? "pill-good" : "pill-bad"}`}>{canBuy ? "Buy eligible" : "Not eligible"}</span>
          </div>
          <div className="position-grid">
            <Metric label="Collateral" value={`${collateral} USDC`} />
            <Metric label="Debt" value={`${debt} USDC`} />
            <Metric label="Asset price" value={`$${price.toFixed(2)}`} />
            <Metric label="Health factor" value={(hfBps / 10000).toFixed(2)} tone={hfBps < 11000 ? "red" : hfBps < 14000 ? "amber" : "green"} />
          </div>
          <div className="rule-box">
            <div className="rule-title">Protection rules</div>
            <div className="rule-row"><span>Minimum health factor to buy</span><strong>&gt;= 1.40</strong></div>
            <div className="rule-row"><span>Safety floor after drop</span><strong>&gt;= 1.02</strong></div>
            <div className="rule-row"><span>Coverage check</span><strong>Automatic</strong></div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Scenario</div><h2>Preview mode</h2></div>
          </div>
          <div className="seg">
            {(["happy", "slash", "reject"] as Scenario[]).map((s) => (
              <button key={s} className={`seg-btn ${scenario === s ? "active" : ""}`} onClick={() => setScenario(s)}>
                {s === "happy" ? "Rescue" : s === "slash" ? "Slash" : "Reject"}
              </button>
            ))}
          </div>
          <p className="muted" style={{ marginTop: 14, lineHeight: 1.6 }}>
            {scenario === "happy" && "Price drops 25%. Guardian repays debt before deadline. Position survives and guardian earns premium."}
            {scenario === "slash" && "Price drops 25%. Guardian misses deadline. Bond is slashed to you."}
            {scenario === "reject" && "G3 asks for 30% coverage. Post-drop HF would be 0.98, below 1.02 floor. Guard rejects the quote."}
          </p>
          <div className="config-box">
            <div className="kv"><span>Trigger / target health factor</span><strong>1.10 / 1.20</strong></div>
            <div className="kv"><span>Price update freshness</span><strong>Every 15s</strong></div>
            <div className="kv"><span>Payment asset</span><strong>USDC</strong></div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div><div className="panel-kicker">Guardian market</div><h2>Select protection quote</h2></div>
          <button className="btn btn-primary" onClick={onNext}>Continue to lifecycle →</button>
        </div>
        <div className="quotes">
          {QUOTES.map((q) => {
            const active = selected.guardian === q.guardian;
            const blocked = !q.buyable;
            return (
              <button key={q.guardian} className={`quote ${active ? "selected" : ""} ${blocked ? "rejected" : ""}`} onClick={() => setSelected(q)}>
                <div className="quote-top">
                  <div className="quote-id">
                    <span className="q-avatar">{q.guardian}</span>
                    <div><div className="q-name">{q.name}</div><div className="q-sub">staked guardian</div></div>
                  </div>
                  <span className={`pill ${q.buyable ? "pill-good" : "pill-bad"}`}>{q.buyable ? "Eligible" : "Rejected"}</span>
                </div>
                <div className="q-price">{fmtUsd(q.premiumUsdc)} <span>/ 7d premium</span></div>
                <div className="q-metrics">
                  <div><span>Coverage</span><strong>{fmtBps(q.coverageDropBps)}</strong></div>
                  <div><span>Advance cap</span><strong>{q.advanceCapUsdc} USDC</strong></div>
                  <div><span>Bond</span><strong>{q.bondUsdc} Mock</strong></div>
                  <div><span>Deadline</span><strong>{q.deadlineSec}s</strong></div>
                </div>
                <div className="q-reason">{q.reason}</div>
              </button>
            );
          })}
        </div>
        {scenario === "reject" && selected.guardian === "G3" && (
          <div className="callout bad">G3 was rejected: a 30% drop would push health factor to 0.98, below the 1.02 safety floor. No policy created and no premium charged.</div>
        )}
      </section>
    </div>
  );
}

function LifecyclePage({
  selected, status, scenario, busy, selectedOk,
  onCreate, onActivate, onDanger, onResolve, onBack, onNext,
}: {
  selected: Quote; status: Status; scenario: Scenario; busy: string; selectedOk: boolean;
  onCreate: () => void; onActivate: () => void; onDanger: () => void; onResolve: () => void;
  onBack: () => void; onNext: () => void;
}) {
  const step = status === "idle" ? 0 : status === "pending" ? 1 : status === "active" ? 2 : status === "danger" ? 3 : 4;
  return (
    <div className="page">
      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Selected policy</div><h2>{selected.guardian} — {selected.name}</h2></div>
            <div className={`status-pill`} data-s={status}>{status}</div>
          </div>
          <div className="policy-grid">
            <Metric label="Premium" value={fmtUsd(selected.premiumUsdc)} />
            <Metric label="Coverage" value={fmtBps(selected.coverageDropBps)} />
            <Metric label="Advance cap" value={`${selected.advanceCapUsdc} USDC`} />
            <Metric label="Guardian bond" value={`${selected.bondUsdc} USDC`} />
            <Metric label="Deadline" value={`${selected.deadlineSec}s`} />
            <Metric label="Mode" value={scenario} tone={scenario === "slash" ? "red" : scenario === "reject" ? "amber" : "green"} />
          </div>
          {!selectedOk && <div className="callout bad" style={{marginTop:14}}>Selected quote is not buyable under current rules. Go back to Market.</div>}
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Action</div><h2>Run lifecycle</h2></div>
          </div>
          <div className="actions-col">
            <ActionRow n={1} title="Create protection request" desc="Lock your reserve and the guardian bond." done={step > 0} active={step===0} disabled={busy!=="" || !selectedOk || status!=="idle"} onClick={onCreate} />
            <ActionRow n={2} title="Confirm payment" desc="Confirm your premium payment and activate protection." done={step > 1} active={step===1} disabled={busy!=="" || status!=="pending"} onClick={onActivate} />
            <ActionRow n={3} title="Simulate price drop" desc="A price drop pushes health factor below the trigger." done={step > 2} active={step===2} disabled={busy!=="" || status!=="active"} onClick={onDanger} tone="warn" />
            <ActionRow n={4} title={scenario==="slash" ? "Miss deadline → Slash" : "Guardian rescue"} desc={scenario==="slash" ? "No rescue in time. The guardian bond is slashed to you." : "Guardian repays debt. Health factor recovers."} done={step > 3} active={step===3} disabled={busy!=="" || status!=="danger"} onClick={onResolve} tone={scenario==="slash" ? "danger" : "good"} />
          </div>
          {busy && <div className="busy">{busy}</div>}
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div><div className="panel-kicker">State machine</div><h2>Policy flow</h2></div>
          <div className="stepper-inline">
            {["Select","Pending","Active","Danger","Resolved"].map((label, i) => (
              <div key={label} className={`step-chip ${i <= step ? "done" : ""} ${i===step ? "current" : ""}`}>{label}</div>
            ))}
          </div>
        </div>
        <div className="flow">
          <FlowNode title="You" sub="Pay protection premium" active={step>=1} />
          <FlowArrow />
          <FlowNode title="Guardian" sub={`Stakes ${selected.bondUsdc} USDC bond`} active={step>=1} />
          <FlowArrow />
          <FlowNode title="Protection rules" sub="Checks health factor, caps, and deadlines" active={step>=2} />
          <FlowArrow />
          <FlowNode title="Danger alert" sub="Price drop starts the rescue window" active={step>=3} bad={status==="danger"} />
          <FlowArrow />
          <FlowNode title={scenario==="slash" ? "Slash" : "Rescue"} sub={scenario==="slash" ? "Bond -> you" : "Debt repaid, HF restored"} active={step>=4} bad={status==="slashed"} good={status==="rescued"} />
        </div>
        <div className="nav-row">
          <button className="btn btn-ghost" onClick={onBack}>← Market</button>
          <button className="btn btn-primary" onClick={onNext} disabled={status==="idle" || status==="pending"}>View outcome →</button>
        </div>
      </section>
    </div>
  );
}

function ActionRow({ n, title, desc, done, active, disabled, onClick, tone }: { n: number; title: string; desc: string; done: boolean; active: boolean; disabled: boolean; onClick: () => void; tone?: "warn"|"danger"|"good" }) {
  return (
    <div className={`action-row ${done ? "done" : ""} ${active ? "active" : ""}`}>
      <div className="action-n">{done ? "✓" : n}</div>
      <div className="action-body"><div className="action-title">{title}</div><div className="action-desc">{desc}</div></div>
      <button className={`btn ${tone==="warn"?"warn":tone==="danger"?"danger":tone==="good"?"good":""}`} disabled={disabled} onClick={onClick}>Run</button>
    </div>
  );
}

function OutcomePage({ status, scenario, onNext, onBack }: { status: Status; scenario: Scenario; onNext: () => void; onBack: () => void }) {
  const rescued = status === "rescued";
  const slashed = status === "slashed";
  return (
    <div className="page">
      <div className="grid-2">
        <section className="panel outcome-card bad-border">
          <div className="panel-kicker">Without Sentinel</div>
          <h2 className="outcome-title red">Liquidated</h2>
          <div className="big-hf red">0.98 <span>HF</span></div>
          <div className="meter"><div className="meter-fill red" style={{width:"39%"}} /></div>
          <ul className="outcome-list">
            <li>ETH drops 25% before protection acts</li>
            <li>Health factor falls below 1.0</li>
            <li>Position gets liquidated</li>
            <li>~70 USDC penalty/loss</li>
            <li>No guardian, no recovery</li>
          </ul>
        </section>

        <section className={`panel outcome-card ${slashed ? "bad-border" : "good-border"}`}>
          <div className="panel-kicker">With Sentinel ({scenario === "slash" ? "slash case" : "G1 rescue"})</div>
          <h2 className={`outcome-title ${slashed ? "red" : "green"}`}>{slashed ? "Slashed / compensated" : rescued ? "Protected" : "Protected (simulated)"}</h2>
          <div className={`big-hf ${slashed ? "red" : "green"}`}>{slashed ? "1.05" : "1.20"} <span>HF</span></div>
          <div className="meter"><div className={`meter-fill ${slashed ? "amber" : "green"}`} style={{width: slashed ? "48%" : rescued ? "72%" : "72%"}} /></div>
          <ul className="outcome-list">
            <li>Same 25% price drop detected</li>
            <li>Danger flag emitted onchain</li>
            {slashed ? (
              <>
                <li>Guardian misses deadline</li>
                <li>Guardian bond slashed to you</li>
                <li>Compensation recorded</li>
              </>
            ) : (
              <>
                <li>Guardian repays 90 (60 reserve + 30 advance)</li>
                <li>Health factor restored to 1.20</li>
                <li>Unused bond returned to guardian</li>
              </>
            )}
          </ul>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div><div className="panel-kicker">Why it matters</div><h2>What the market proves</h2></div>
        </div>
        <div className="proof-grid">
          <ProofCard title="Permissionless supply" text="Any guardian can stake and quote. You choose based on price, coverage, cap, and bond." />
          <ProofCard title="Deterministic enforcement" text="The contract computes HF and validates repayment. An agent cannot fake a rescue." />
          <ProofCard title="Economic accountability" text="Premiums reward performance. Missed deadlines slash bonded collateral." />
          <ProofCard title="Clear records" text="Every key action is recorded so the outcome is easy to verify." />
        </div>
        <div className="nav-row">
          <button className="btn btn-ghost" onClick={onBack}>← Lifecycle</button>
          <button className="btn btn-primary" onClick={onNext}>View audit & ledger →</button>
        </div>
      </section>
    </div>
  );
}

function ProofCard({ title, text }: { title: string; text: string }) {
  return <div className="proof-card"><h3>{title}</h3><p>{text}</p></div>;
}

function AuditPage({ ledger, events, onBack }: { ledger: { real: {label:string;value:number;note:string}[]; mock: {label:string;value:number;note:string}[] }; events: EventItem[]; onBack: () => void }) {
  return (
    <div className="page">
      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Ledger</div><h2>Real vs Mock (separate)</h2></div>
          </div>
          <div className="ledger-group">
            <div className="ledger-title real">Premium balance <span>USDC</span></div>
            {ledger.real.map((r) => (
              <div key={r.label} className="ledger-row">
                <span>{r.label}<small>{r.note}</small></span>
                <strong className={r.value < 0 ? "red" : ""}>{r.value < 0 ? "-" : ""}{fmtUsd(Math.abs(r.value))}</strong>
              </div>
            ))}
          </div>
          <div className="ledger-group">
            <div className="ledger-title mock">Protection balance <span>USDC</span></div>
            {ledger.mock.map((r) => (
              <div key={r.label} className="ledger-row">
                <span>{r.label}<small>{r.note}</small></span>
                <strong>{r.value.toFixed(2)}</strong>
              </div>
            ))}
          </div>
          <div className="callout amber">Premium and protection balances are tracked separately for clarity.</div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div><div className="panel-kicker">Policy summary</div><h2>How this protection works</h2></div>
          </div>
          <div className="kv"><span>Protection trigger</span><strong>Health factor below 1.10</strong></div>
          <div className="kv"><span>Recovery target</span><strong>Health factor back to 1.20</strong></div>
          <div className="kv"><span>Payment asset</span><strong>USDC</strong></div>
          <div className="kv"><span>Guardian deadline</span><strong>30 seconds (preview)</strong></div>
          <div className="kv"><span>If guardian fails</span><strong>Bond is slashed to you</strong></div>
          <div className="muted small" style={{marginTop:14,lineHeight:1.6}}>
            This preview shows the full protection flow end-to-end.
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div><div className="panel-kicker">Audit trail</div><h2>Event log</h2></div>
          <div className="muted small">{events.length} events</div>
        </div>
        <div className="events">
          {events.length === 0 ? <div className="empty">No events yet. Run the lifecycle from Market → Lifecycle.</div> : events.map((e, i) => (
            <div key={i} className={`event ${e.tone}`}><span className="event-t">{e.t}</span><span>{e.msg}</span></div>
          ))}
        </div>
        <div className="nav-row">
          <button className="btn btn-ghost" onClick={onBack}>← Outcome</button>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "green" | "amber" | "red" }) {
  return <div className="metric"><div className="metric-label">{label}</div><div className={`metric-value ${tone || ""}`}>{value}</div></div>;
}
function FlowNode({ title, sub, active, bad, good }: { title: string; sub: string; active?: boolean; bad?: boolean; good?: boolean }) {
  return <div className={`flow-node ${active ? "active" : ""} ${bad ? "bad" : ""} ${good ? "good" : ""}`}><div className="flow-title">{title}</div><div className="flow-sub">{sub}</div></div>;
}
function FlowArrow() { return <div className="flow-arrow"><span /></div>; }
function short(addr: string) { return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr; }
function pageTitle(p: AppPage) { return ({ market: "Protection Market", lifecycle: "Policy Lifecycle", outcome: "Outcome", audit: "Activity & Balances" } as const)[p]; }
function pageSub(p: AppPage) {
  return ({
    market: "Review your position and pick a guardian quote. Unsafe coverage is rejected automatically.",
    lifecycle: "Create a protection request, confirm payment, simulate danger, then see rescue or slash.",
    outcome: "Compare the same crash with and without Sentinel protection.",
    audit: "Track your balances and see a clear timeline of what happened.",
  } as const)[p];
}

const css = `
.app { display:flex; min-height:100vh; background:#F5F7FF; color:#1E1B4B; }
.sidebar { width:270px; flex:0 0 270px; border-right:1px solid #E0E7FF; background:#FFFFFF; padding:24px 18px; position:sticky; top:0; align-self:flex-start; min-height:100vh; display:flex; flex-direction:column; gap:18px; }
.brand { display:flex; gap:12px; align-items:center; cursor:pointer; }
.brand-mark { width:40px; height:40px; border-radius:12px; background:linear-gradient(135deg,#3B82F6,#6366F1); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; font-size:14px; }
.brand-name { font-weight:700; font-size:15px; color:#1E1B4B; }
.brand-sub { font-size:12px; color:#6366F1; opacity:.75; margin-top:2px; }
.nav { display:flex; flex-direction:column; gap:8px; margin-top:8px; }
.nav-btn { display:flex; gap:12px; align-items:flex-start; padding:12px 12px; background:transparent; border:1px solid transparent; border-radius:12px; text-align:left; }
.nav-btn:hover { background:#F5F7FF; border-color:#E0E7FF; }
.nav-btn.active { background:#EEF2FF; border-color:#C7D2FE; box-shadow:inset 3px 0 0 #4F46E5; }
.nav-n { width:22px; height:22px; border-radius:999px; background:#EEF2FF; color:#6366F1; display:flex; align-items:center; justify-content:center; font-size:11px; flex:0 0 auto; margin-top:2px; border:1px solid #E0E7FF; }
.nav-btn.active .nav-n { background:#4F46E5; color:#fff; border-color:#4F46E5; }
.nav-text strong { display:block; font-size:14px; color:#1E1B4B; }
.nav-text small { display:block; color:#6366F1; opacity:.75; font-size:12px; margin-top:3px; }
.side-card { background:#F5F7FF; border:1px solid #E0E7FF; border-radius:14px; padding:14px; }
.side-label { font-size:11px; color:#6366F1; opacity:.75; text-transform:uppercase; letter-spacing:.08em; margin-bottom:8px; }
.side-value { font-size:14px; font-weight:600; word-break:break-all; color:#1E1B4B; }
.side-muted { color:#6366F1; opacity:.75; font-size:12px; margin-top:4px; }
.side-foot { margin-top:auto; font-size:12px; color:#6366F1; opacity:.8; line-height:1.6; padding:10px 4px; }

.main { flex:1; min-width:0; padding:28px 28px 48px; max-width:1280px; }
.page-top { display:flex; justify-content:space-between; gap:24px; align-items:flex-start; margin-bottom:24px; flex-wrap:wrap; }
.eyebrow { color:#6366F1; font-size:12px; font-weight:700; letter-spacing:.12em; text-transform:uppercase; margin-bottom:10px; }
.page-title { margin:0; font-size:38px; line-height:1.1; letter-spacing:-.02em; color:#1E1B4B; }
.page-sub { margin:10px 0 0; color:#5B5F8A; max-width:760px; line-height:1.6; }
.top-right { display:flex; gap:10px; flex-wrap:wrap; }
.mini-stat { background:#FFFFFF; border:1px solid #E0E7FF; border-radius:12px; padding:10px 14px; min-width:90px; box-shadow:0 1px 2px #1e1b4b08; }
.mini-stat span { display:block; font-size:11px; color:#6366F1; opacity:.75; margin-bottom:4px; text-transform:uppercase; letter-spacing:.05em; }
.mini-stat strong { font-size:18px; color:#1E1B4B; }
.green { color:#059669; } .amber { color:#D97706; } .red { color:#DC2626; }

.page { display:flex; flex-direction:column; gap:18px; }
.panel { background:#FFFFFF; border:1px solid #E0E7FF; border-radius:18px; padding:22px; box-shadow:0 1px 3px #1e1b4b0a; }
.panel-head { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; margin-bottom:18px; flex-wrap:wrap; }
.panel-kicker { color:#6366F1; font-size:11px; font-weight:700; letter-spacing:.1em; text-transform:uppercase; margin-bottom:8px; }
.panel h2 { margin:0; font-size:22px; letter-spacing:-.01em; color:#1E1B4B; }
.grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
.position-grid, .policy-grid { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; }
.metric { background:#F5F7FF; border:1px solid #E0E7FF; border-radius:12px; padding:14px; }
.metric-label { font-size:12px; color:#6366F1; opacity:.8; margin-bottom:6px; }
.metric-value { font-size:22px; font-weight:700; color:#1E1B4B; }
.rule-box, .config-box { margin-top:16px; padding-top:14px; border-top:1px solid #E0E7FF; }
.rule-title { font-size:13px; font-weight:600; margin-bottom:10px; color:#1E1B4B; }
.rule-row, .kv { display:flex; justify-content:space-between; gap:12px; padding:8px 0; border-bottom:1px solid #EEF2FF; font-size:13px; }
.rule-row span, .kv span { color:#5B5F8A; }
.rule-row:last-child, .kv:last-child { border-bottom:0; }

.seg { display:flex; gap:6px; background:#F5F7FF; border:1px solid #E0E7FF; padding:4px; border-radius:10px; width:fit-content; flex-wrap:wrap; }
.seg-btn { background:transparent; border:0; color:#6366F1; padding:9px 14px; border-radius:8px; font-size:13px; font-weight:600; opacity:.85; }
.seg-btn.active { background:#FFFFFF; color:#1E1B4B; opacity:1; box-shadow:0 1px 2px #1e1b4b14; border:1px solid #E0E7FF; }
.muted { color:#5B5F8A; } .small { font-size:12px; }

.quotes { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:14px; }
.quote { background:#F8FAFF; border:1px solid #E0E7FF; border-radius:16px; padding:18px; text-align:left; transition:.15s; }
.quote:hover { transform:translateY(-1px); border-color:#A5B4FC; box-shadow:0 6px 18px #6366f112; }
.quote.selected { border-color:#6366F1; box-shadow:0 0 0 2px #6366f12a, 0 10px 24px #6366f118; background:#FFFFFF; }
.quote.rejected { opacity:.78; }
.quote-top { display:flex; justify-content:space-between; gap:10px; margin-bottom:16px; align-items:flex-start; }
.quote-id { display:flex; gap:12px; align-items:center; }
.q-avatar { width:42px; height:42px; border-radius:12px; background:linear-gradient(135deg,#3B82F6,#6366F1); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; }
.q-name { font-weight:700; font-size:15px; color:#1E1B4B; } .q-sub { font-size:12px; color:#6366F1; opacity:.75; margin-top:2px; }
.q-price { font-size:30px; font-weight:800; margin-bottom:16px; letter-spacing:-.02em; color:#1E1B4B; }
.q-price span { font-size:13px; color:#6366F1; opacity:.75; font-weight:500; letter-spacing:0; }
.q-metrics { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:14px; }
.q-metrics span { display:block; font-size:11px; color:#6366F1; opacity:.75; margin-bottom:4px; }
.q-metrics strong { font-size:14px; color:#1E1B4B; }
.q-reason { font-size:12px; color:#5B5F8A; line-height:1.55; min-height:36px; }
.pill { font-size:11px; font-weight:700; padding:6px 10px; border-radius:999px; white-space:nowrap; }
.pill-good { background:#ECFDF5; color:#059669; border:1px solid #A7F3D0; } .pill-bad { background:#FEF2F2; color:#DC2626; border:1px solid #FECACA; }

.btn { background:#FFFFFF; border:1px solid #C7D2FE; color:#1E1B4B; padding:11px 16px; border-radius:10px; font-size:13px; font-weight:700; }
.btn:hover:not(:disabled) { background:#F5F7FF; border-color:#A5B4FC; }
.btn:disabled { opacity:.5; cursor:not-allowed; }
.btn-primary { background:#4F46E5; color:#FFFFFF; border-color:#4F46E5; box-shadow:0 4px 12px #4f46e530; }
.btn-primary:hover:not(:disabled) { background:#4338CA; border-color:#4338CA; }
.btn-ghost { background:transparent; border-color:#C7D2FE; color:#4338CA; }
.btn.warn { border-color:#FCD34D; background:#FFFBEB; color:#92400E; }
.btn.good { border-color:#A7F3D0; background:#ECFDF5; color:#065F46; }
.btn.danger { border-color:#FECACA; background:#FEF2F2; color:#991B1B; }
.btn.small { padding:8px 10px; font-size:12px; }

.callout { margin-top:16px; padding:13px 14px; border-radius:12px; font-size:13px; line-height:1.6; }
.callout.bad { background:#FEF2F2; border:1px solid #FECACA; color:#991B1B; }
.callout.amber { background:#FFFBEB; border:1px solid #FDE68A; color:#92400E; }

.actions-col { display:flex; flex-direction:column; gap:10px; }
.action-row { display:flex; gap:14px; align-items:center; padding:14px; background:#F8FAFF; border:1px solid #E0E7FF; border-radius:12px; }
.action-row.active { border-color:#A5B4FC; background:#EEF2FF; }
.action-row.done { border-color:#C7D2FE; }
.action-n { width:28px; height:28px; border-radius:999px; background:#E0E7FF; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; flex:0 0 auto; color:#4F46E5; }
.action-row.done .action-n { background:#4F46E5; color:#fff; }
.action-body { flex:1; min-width:0; }
.action-title { font-weight:700; font-size:14px; margin-bottom:4px; color:#1E1B4B; }
.action-desc { font-size:12px; color:#5B5F8A; line-height:1.5; }
.busy { margin-top:14px; color:#4F46E5; font-size:13px; font-weight:600; }

.stepper-inline { display:flex; gap:8px; flex-wrap:wrap; }
.step-chip { padding:7px 10px; border-radius:999px; background:#F5F7FF; border:1px solid #E0E7FF; color:#6366F1; font-size:12px; font-weight:600; opacity:.85; }
.step-chip.done { color:#1E1B4B; opacity:1; } .step-chip.current { border-color:#6366F1; color:#4338CA; background:#EEF2FF; opacity:1; }
.flow { display:flex; gap:10px; align-items:stretch; flex-wrap:wrap; }
.flow-node { flex:1; min-width:150px; background:#F8FAFF; border:1px solid #E0E7FF; border-radius:14px; padding:16px; }
.flow-node.active { border-color:#A5B4FC; background:#EEF2FF; } .flow-node.good { border-color:#A7F3D0; background:#ECFDF5; } .flow-node.bad { border-color:#FECACA; background:#FEF2F2; }
.flow-title { font-weight:700; margin-bottom:6px; color:#1E1B4B; } .flow-sub { font-size:12px; color:#5B5F8A; line-height:1.55; }
.flow-arrow { display:flex; align-items:center; color:#818CF8; padding:0 2px; }
.flow-arrow span { width:18px; height:2px; background:#C7D2FE; position:relative; display:block; }
.flow-arrow span:after { content:''; position:absolute; right:-2px; top:-3px; border:4px solid transparent; border-left-color:#C7D2FE; }
.nav-row { display:flex; justify-content:space-between; gap:12px; margin-top:20px; flex-wrap:wrap; }

.outcome-card { min-height:100%; }
.bad-border { border-color:#FECACA; } .good-border { border-color:#A7F3D0; }
.outcome-title { font-size:28px; margin:0 0 10px; color:#1E1B4B; }
.big-hf { font-size:52px; font-weight:800; letter-spacing:-.03em; margin:8px 0 16px; }
.big-hf span { font-size:16px; color:#6366F1; opacity:.75; font-weight:500; }
.meter { height:10px; background:#E0E7FF; border-radius:999px; overflow:hidden; margin-bottom:18px; }
.meter-fill { height:100%; border-radius:999px; }
.meter-fill.red { background:linear-gradient(90deg,#F87171,#DC2626); }
.meter-fill.green { background:linear-gradient(90deg,#34D399,#059669); }
.meter-fill.amber { background:linear-gradient(90deg,#FBBF24,#D97706); }
.outcome-list { margin:0; padding-left:18px; color:#3E4270; line-height:1.8; }
.proof-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; }
.proof-card { background:#F8FAFF; border:1px solid #E0E7FF; border-radius:14px; padding:16px; }
.proof-card h3 { margin:0 0 8px; font-size:15px; color:#1E1B4B; } .proof-card p { margin:0; color:#5B5F8A; font-size:13px; line-height:1.6; }

.ledger-group { margin-bottom:18px; }
.ledger-title { display:flex; justify-content:space-between; gap:10px; font-size:13px; font-weight:700; margin-bottom:10px; }
.ledger-title.real { color:#4F46E5; } .ledger-title.mock { color:#7C3AED; } .ledger-title span { color:#6366F1; opacity:.7; font-weight:500; }
.ledger-row { display:flex; justify-content:space-between; gap:16px; padding:10px 0; border-bottom:1px solid #EEF2FF; font-size:14px; }
.ledger-row span { color:#3E4270; } .ledger-row small { display:block; color:#6366F1; opacity:.7; font-size:11px; margin-top:3px; }
.events { display:flex; flex-direction:column; min-height:120px; }
.event { padding:12px 0; border-bottom:1px solid #EEF2FF; font-size:13px; line-height:1.6; display:flex; gap:10px; }
.event-t { color:#6366F1; opacity:.7; font-variant-numeric:tabular-nums; white-space:nowrap; }
.event.ok { color:#047857; } .event.warn { color:#B45309; } .event.bad { color:#B91C1C; } .event.info { color:#3E4270; }
.empty { color:#5B5F8A; padding:18px 0; }

.status-pill { display:inline-flex; align-items:center; padding:7px 12px; border-radius:999px; font-size:12px; font-weight:800; text-transform:uppercase; background:#EEF2FF; color:#4F46E5; width:fit-content; border:1px solid #E0E7FF; }
.status-pill[data-s="active"], .status-pill[data-s="pending"] { background:#E0E7FF; color:#4338CA; }
.status-pill[data-s="danger"] { background:#FEF3C7; color:#B45309; border-color:#FDE68A; }
.status-pill[data-s="rescued"] { background:#D1FAE5; color:#047857; border-color:#A7F3D0; }
.status-pill[data-s="slashed"] { background:#FEE2E2; color:#B91C1C; border-color:#FECACA; }

/* Landing */
.landing { max-width:1240px; margin:0 auto; padding:24px 24px 64px; color:#1E1B4B; }
.landing-nav { display:flex; justify-content:space-between; align-items:center; gap:20px; padding:10px 0 28px; flex-wrap:wrap; }
.landing-nav-right { display:flex; gap:12px; align-items:center; }
.net-badge { font-size:12px; color:#4338CA; background:#EEF2FF; border:1px solid #C7D2FE; padding:8px 12px; border-radius:999px; font-weight:600; }
.hero { display:grid; grid-template-columns:1.1fr .9fr; gap:28px; align-items:center; padding:30px 0 28px; }
.hero-title { font-size:62px; line-height:1.02; margin:0; letter-spacing:-.04em; max-width:760px; color:#1E1B4B; }
.grad { background:linear-gradient(135deg,#3B82F6 0%,#6366F1 100%); -webkit-background-clip:text; background-clip:text; color:transparent; }
.hero-sub { font-size:18px; line-height:1.75; color:#4B4F7A; max-width:700px; margin:22px 0 0; }
.hero-actions { display:flex; gap:12px; margin-top:28px; flex-wrap:wrap; }
.hero-note { margin-top:16px; font-size:13px; color:#6366F1; opacity:.85; }
.hero-visual { display:flex; justify-content:flex-end; }
.visual-card { width:min(100%,460px); background:#FFFFFF; border:1px solid #E0E7FF; border-radius:24px; padding:24px; box-shadow:0 20px 50px #6366f118; }
.visual-top { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; }
.visual-label { color:#6366F1; font-size:13px; font-weight:600; }
.visual-hf-num { font-size:72px; font-weight:800; line-height:1; letter-spacing:-.04em; color:#4F46E5; }
.visual-hf-label { color:#5B5F8A; margin-top:8px; }
.visual-bar { margin:20px 0; height:10px; background:#E0E7FF; border-radius:999px; overflow:hidden; }
.visual-bar-fill { height:100%; background:linear-gradient(90deg,#3B82F6,#6366F1); border-radius:999px; }
.visual-rows { display:flex; flex-direction:column; gap:12px; }
.visual-rows div { display:flex; justify-content:space-between; gap:16px; font-size:14px; padding-bottom:10px; border-bottom:1px solid #EEF2FF; }
.visual-rows div:last-child { border-bottom:0; padding-bottom:0; }
.visual-rows span { color:#5B5F8A; }
.visual-rows strong { color:#1E1B4B; }
.landing-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin-top:26px; }
.feature { background:#FFFFFF; border:1px solid #E0E7FF; border-radius:18px; padding:22px; box-shadow:0 2px 8px #1e1b4b08; }
.feature-icon { font-size:12px; font-weight:800; color:#4F46E5; margin-bottom:14px; background:#EEF2FF; display:inline-block; padding:6px 8px; border-radius:8px; }
.feature h3 { margin:0 0 8px; font-size:18px; color:#1E1B4B; }
.feature p { margin:0; color:#5B5F8A; line-height:1.7; font-size:14px; }
.landing-flow { margin-top:24px; display:flex; align-items:center; gap:14px; padding:20px; border:1px solid #E0E7FF; border-radius:18px; background:#FFFFFF; flex-wrap:wrap; }
.flow-step { display:flex; gap:12px; align-items:center; min-width:180px; }
.flow-n { width:32px; height:32px; border-radius:999px; background:linear-gradient(135deg,#3B82F6,#6366F1); color:#fff; display:flex; align-items:center; justify-content:center; font-weight:800; }
.flow-step strong { display:block; font-size:14px; color:#1E1B4B; }
.flow-step span { display:block; font-size:12px; color:#5B5F8A; margin-top:3px; }
.flow-line { flex:1; height:1px; background:#C7D2FE; min-width:20px; }

@media (max-width: 1100px) {
  .hero, .grid-2, .landing-grid, .proof-grid { grid-template-columns:1fr; }
  .quotes { grid-template-columns:1fr; }
  .hero-title { font-size:48px; }
}
@media (max-width: 860px) {
  .app { flex-direction:column; }
  .sidebar { width:auto; flex:none; position:static; min-height:auto; border-right:0; border-bottom:1px solid #E0E7FF; }
  .main { padding:20px; }
  .page-title { font-size:32px; }
  .top-right { width:100%; }
}
`;
