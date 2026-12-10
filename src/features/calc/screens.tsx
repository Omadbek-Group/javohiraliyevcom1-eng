import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { calculationsRepo, useLiveQuery, type Calculation } from '../../core/db';
import { formatMoney, formatNumber, formatDate } from '../../core/format';
import { common, useT } from '../../core/i18n';
import type { IconName } from '../../core/icons';
import { navigate, useParams, useQuery } from '../../core/router';
import { shareText } from '../../core/share';
import {
  Button, Card, Disclaimer, EmptyState, IconButton, ListGroup, ListItem, NumberField, Screen, SearchField, Tabs, confirmDialog, toast,
} from '../../core/ui';
import { addToEstimate } from '../estimate/api';
import { CALCULATORS, findCalculator, parseInputs, runCalculator, type CalcDef, type CategoryKey, type Out, type UnitSym } from './calculators';
import { calcI18n } from './i18n';
import './calc.css';

const CATEGORIES: readonly CategoryKey[] = ['walls', 'mixes', 'finish', 'roof', 'geometry', 'money', 'units'];
/** Units that have a translated label in common.unit. */
const COMMON_UNIT: Partial<Record<UnitSym, string>> = {
  m: 'm', 'm²': 'm2', 'm³': 'm3', mm: 'mm', cm: 'cm', ft: 'ft', in: 'in', kg: 'kg', t: 't', L: 'l', km: 'km',
  pcs: 'pcs', bag: 'pack', roll: 'roll', sheet: 'sheet', sotix: 'sotix',
};
const iconOf = (id: string): IconName => {
  const map: Record<string, IconName> = { gasBlock: 'block', foamBlock: 'block', cinderBlock: 'block', roofing: 'roof', wallArea: 'wall', floorArea: 'floor', ceilingArea: 'ceiling', roomVolume: 'volume', landArea: 'land', squareMeter: 'area', cubicMeter: 'volume', materialCost: 'price', labor: 'worker', transport: 'truck', converter: 'convert' };
  return map[id] ?? (id as IconName);
};

function useUnit() {
  const tc = useT(common);
  return (u: UnitSym) => (COMMON_UNIT[u] ? tc(`unit.${COMMON_UNIT[u]}` as never) : u);
}

function formatOut(o: Out, unit: (u: UnitSym) => string): string {
  return o.unit === 'UZS' ? formatMoney(o.value) : `${formatNumber(o.value, 2)} ${unit(o.unit)}`;
}

export function CalcHub() {
  const t = useT(calcI18n);
  const [mode, setMode] = useState<'basic' | 'scientific' | 'construction'>('basic');
  const [showTools, setShowTools] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  if (mode === 'construction') {
    return (
      <Screen title={t('title')} back={false} large actions={<IconButton icon="save" label={t('saved')} onClick={() => navigate('savedCalculations')} />}>
        <Button block variant="secondary" onClick={() => setMode('basic')}>Kalkulyatorga qaytish</Button>
        <ConstructionCalculators />
      </Screen>
    );
  }

  return (
    <Screen noTopBar className="calc-screen calc-screen--iphone">
      <div className="iphone-calculator">
        <div className="iphone-toolbar">
          <button type="button" aria-label="Hisoblash tarixi" aria-expanded={showHistory} onClick={() => setShowHistory((value) => !value)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3.5 11a8.5 8.5 0 1 1 2.2 5.7M3.5 5.5V11h5.5M12 7v5l3.2 2" />
            </svg>
          </button>
          <span />
          <button type="button" aria-label="Kalkulyator vositalari" aria-expanded={showTools} onClick={() => setShowTools((value) => !value)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="2.5" width="14" height="19" rx="3" />
              <path d="M8.5 6h7M8.5 10.5h2M13.5 10.5h2M8.5 14.5h2M13.5 14.5h2M8.5 18h2M13.5 18h2" />
            </svg>
          </button>
        </div>
        {showTools && (
          <div className="iphone-tools-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => { setMode(mode === 'scientific' ? 'basic' : 'scientific'); setShowTools(false); }}>
              {mode === 'scientific' ? 'Oddiy kalkulyator' : 'Ilmiy funksiyalar'}
            </button>
            <button type="button" role="menuitem" onClick={() => setMode('construction')}>Qurilish hisoblari</button>
            <button type="button" role="menuitem" onClick={() => navigate('savedCalculations')}>Saqlangan hisob-kitoblar</button>
          </div>
        )}
        <ScientificCalculator
          advanced={mode === 'scientific'}
          showHistory={showHistory}
          onToggleHistory={() => setShowHistory((value) => !value)}
        />
      </div>
    </Screen>
  );
}

type CalculatorHistory = { id: number; expression: string; result: string };

function formatExpression(expression: string): string {
  return expression.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\bpi\b/g, 'π').replace(/(\d)\.(\d)/g, '$1,$2');
}

function evaluateExpression(expression: string, angleMode: 'deg' | 'rad'): number {
  const source = expression.replace(/\s/g, '');
  const tokens = source.match(/(?:\d*\.?\d+(?:e[+-]?\d+)?)|[A-Za-z]+|./gi);
  if (!tokens || tokens.join('') !== source) throw new Error('Xato ifoda');
  let index = 0;
  const toRadians = (value: number) => angleMode === 'deg' ? value * Math.PI / 180 : value;
  const fromRadians = (value: number) => angleMode === 'deg' ? value * 180 / Math.PI : value;

  const parseExpression = (): number => {
    let value = parseTerm();
    while (index < tokens.length && (tokens[index] === '+' || tokens[index] === '-')) {
      const op = tokens[index++];
      const right = parseTerm();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  };
  const parseTerm = (): number => {
    let value = parseUnary();
    while (index < tokens.length && (tokens[index] === '*' || tokens[index] === '/')) {
      const op = tokens[index++];
      const right = parseUnary();
      if (op === '/' && right === 0) throw new Error('Nolga bo‘lish mumkin emas');
      value = op === '*' ? value * right : value / right;
    }
    return value;
  };
  const parseUnary = (): number => {
    if (tokens[index] === '+') { index++; return parseUnary(); }
    if (tokens[index] === '-') { index++; return -parseUnary(); }
    return parsePower();
  };
  const parsePower = (): number => {
    let value = parsePostfix();
    if (tokens[index] === '^') {
      index++;
      value = Math.pow(value, parseUnary());
    }
    return value;
  };
  const parsePostfix = (): number => {
    let value = parsePrimary();
    while (tokens[index] === '!') {
      index++;
      if (!Number.isInteger(value) || value < 0 || value > 170) throw new Error('Noto‘g‘ri faktorial');
      let result = 1;
      for (let i = 2; i <= value; i++) result *= i;
      value = result;
    }
    while (tokens[index] === '%') {
      index++;
      value /= 100;
    }
    return value;
  };
  const parsePrimary = (): number => {
    const token = tokens[index++];
    if (token === undefined) throw new Error('Natija to‘liq emas');
    if (token === '(') {
      const value = parseExpression();
      if (tokens[index] !== ')') throw new Error('Qavs yopilmagan');
      index++;
      return value;
    }
    if (/^(?:\d|\.)/.test(token)) {
      const value = Number(token);
      if (!Number.isFinite(value)) throw new Error('Noto‘g‘ri son');
      return value;
    }
    const name = token.toLowerCase();
    if (name === 'pi') return Math.PI;
    if (name === 'e') return Math.E;
    const functions: Record<string, (value: number) => number> = {
      sin: (v) => Math.sin(toRadians(v)), cos: (v) => Math.cos(toRadians(v)), tan: (v) => Math.tan(toRadians(v)),
      asin: (v) => fromRadians(Math.asin(v)), acos: (v) => fromRadians(Math.acos(v)), atan: (v) => fromRadians(Math.atan(v)),
      log: (v) => Math.log10(v), ln: (v) => Math.log(v), sqrt: (v) => Math.sqrt(v), abs: (v) => Math.abs(v),
      exp: (v) => Math.exp(v), floor: (v) => Math.floor(v), ceil: (v) => Math.ceil(v),
    };
    if (functions[name]) {
      if (tokens[index] !== '(') throw new Error('Argument kiritilmagan');
      index++;
      const value = parseExpression();
      if (tokens[index] !== ')') throw new Error('Qavs yopilmagan');
      index++;
      const result = functions[name](value);
      if (!Number.isFinite(result)) throw new Error('Natija aniqlanmadi');
      return result;
    }
    throw new Error('Nomaʼlum qiymat');
  };

  const result = parseExpression();
  if (index !== tokens.length) throw new Error('Xato ifoda');
  if (!Number.isFinite(result)) throw new Error('Natija aniqlanmadi');
  return result;
}

function ScientificCalculator({
  advanced,
  showHistory,
  onToggleHistory,
}: {
  advanced: boolean;
  showHistory: boolean;
  onToggleHistory: () => void;
}) {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('0');
  const [calculated, setCalculated] = useState(false);
  const [angleMode, setAngleMode] = useState<'deg' | 'rad'>('deg');
  const [inverse, setInverse] = useState(false);
  const [memory, setMemory] = useState(0);
  const [history, setHistory] = useState<CalculatorHistory[]>(() => {
    try { return JSON.parse(localStorage.getItem('usta360-calculator-history') ?? '[]') as CalculatorHistory[]; } catch { return []; }
  });

  useEffect(() => {
    localStorage.setItem('usta360-calculator-history', JSON.stringify(history));
  }, [history]);

  const append = (value: string) => {
    setExpression((current) => calculated && /^[0-9.]$/.test(value) ? value : current + value);
    setCalculated(false);
  };
  const clear = () => { setExpression(''); setResult('0'); setCalculated(false); };
  const backspace = () => { setExpression((value) => value.slice(0, -1)); setCalculated(false); };
  const toggleSign = () => {
    setExpression((current) => {
      const match = current.match(/(^|[+\-*/^(])(\d*\.?\d+)$/);
      if (!match) return current ? `-(${current})` : `-${result}`;
      const token = match[2];
      if (!token) return current;
      const start = current.length - token.length;
      const number = token.startsWith('-') ? token.slice(1) : `-${token}`;
      return current.slice(0, start) + number;
    });
    setCalculated(false);
  };
  const calculate = () => {
    if (!expression.trim()) return;
    try {
      const value = evaluateExpression(expression, angleMode);
      const formatted = Number.isInteger(value) ? String(value) : Number(value.toPrecision(12)).toString();
      setResult(formatted);
      setCalculated(true);
      setHistory((items) => [{ id: Date.now(), expression: formatExpression(expression), result: formatted }, ...items].slice(0, 30));
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Xato');
      setCalculated(true);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (/^[0-9+\-*/().%^]$/.test(event.key)) append(event.key);
      if (event.key === ',') append('.');
      if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); calculate(); }
      if (event.key === 'Backspace') backspace();
      if (event.key === 'Escape') clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const appendFunction = (normal: string, inverseName: string) => append(`${inverse ? inverseName : normal}(`);
  const scientific = [
    { label: 'MC', action: () => setMemory(0) },
    { label: 'MR', action: () => append(String(memory)) },
    { label: 'M+', action: () => { const value = Number(result); if (Number.isFinite(value)) setMemory((m) => m + value); } },
    { label: 'M-', action: () => { const value = Number(result); if (Number.isFinite(value)) setMemory((m) => m - value); } },
    { label: '2nd', action: () => setInverse((value) => !value), active: inverse },
  ];
  const functionKeys = [
    { label: inverse ? 'asin' : 'sin', action: () => appendFunction('sin', 'asin') },
    { label: inverse ? 'acos' : 'cos', action: () => appendFunction('cos', 'acos') },
    { label: inverse ? 'atan' : 'tan', action: () => appendFunction('tan', 'atan') },
    { label: 'ln', action: () => append('ln(') },
    { label: 'log', action: () => append('log(') },
    { label: '√', action: () => append('sqrt(') },
    { label: 'xʸ', action: () => append('^') },
    { label: 'x!', action: () => append('!') },
    { label: 'π', action: () => append('pi') },
    { label: 'e', action: () => append('e') },
  ];
  const keypad: { label: ReactNode; value?: string; action?: () => void; tone?: 'operator' | 'equal' | 'utility'; ariaLabel?: string }[] = [
    { label: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5 3 12l6 7h12V5H9Z" /><path d="m13 9 5 6m0-6-5 6" /></svg>, action: backspace, tone: 'utility', ariaLabel: 'Orqaga oʻchirish' },
    { label: 'AC', action: clear, tone: 'utility' },
    { label: '%', value: '%', tone: 'utility' },
    { label: '÷', value: '/', tone: 'operator' },
    { label: '7', value: '7' }, { label: '8', value: '8' }, { label: '9', value: '9' }, { label: '×', value: '*', tone: 'operator' },
    { label: '4', value: '4' }, { label: '5', value: '5' }, { label: '6', value: '6' }, { label: '−', value: '-', tone: 'operator' },
    { label: '1', value: '1' }, { label: '2', value: '2' }, { label: '3', value: '3' }, { label: '+', value: '+', tone: 'operator' },
    { label: '+/−', action: toggleSign, tone: 'utility' }, { label: '0', value: '0' },
    { label: ',', action: () => append('.'), tone: 'utility' },
    { label: '=', action: calculate, tone: 'equal' },
  ];
  const displayResult = calculated ? result.replace(/(\d)\.(\d)/g, '$1,$2') : expression ? formatExpression(expression) : '0';
  const displayFontSize = Math.min(84, Math.max(28, 620 / displayResult.length));

  return (
    <div className="scientific-calculator">
      <div className="calculator-display" aria-live="polite">
        <div className="calculator-display__expression">{calculated ? formatExpression(expression) : ''}</div>
        <div className="calculator-display__result" style={{ fontSize: `${displayFontSize}px` }}>{displayResult}</div>
      </div>
      {advanced && (
        <>
          <div className="calculator-angle-row">
            <button type="button" onClick={() => setAngleMode((mode) => mode === 'deg' ? 'rad' : 'deg')}>{angleMode.toUpperCase()}</button>
            <button type="button" onClick={() => setInverse((value) => !value)} className={inverse ? 'is-active' : ''}>2nd</button>
          </div>
          <div className="calculator-memory-grid">
            {scientific.filter((button) => button.label !== '2nd').map((button) => <button key={button.label} type="button" onClick={button.action}>{button.label}</button>)}
          </div>
          <div className="calculator-function-grid">
            {functionKeys.map((button) => <button key={button.label} type="button" onClick={button.action}>{button.label}</button>)}
          </div>
        </>
      )}
      <div className="calculator-keypad">
        {keypad.map((key, index) => (
          <button key={index} type="button" className={key.tone ? `tone-${key.tone}` : ''} aria-label={key.ariaLabel} onClick={key.action ?? (() => append(key.value ?? String(key.label)))}>{key.label}</button>
        ))}
      </div>
      {showHistory && (
        <section className="calculator-history">
          <div className="calculator-history__header">
            <h2>Hisoblash tarixi</h2>
            {history.length > 0 && <button type="button" onClick={() => setHistory([])}>Tozalash</button>}
            <button type="button" aria-label="Tarix oynasini yopish" onClick={onToggleHistory}>Yopish</button>
          </div>
          {history.length === 0 ? <p>Hali hisob-kitoblar yoʻq</p> : (
            <div className="calculator-history__list">
              {history.map((item) => (
                <button type="button" key={item.id} onClick={() => {
                  setExpression(item.expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/(\d),(\d)/g, '$1.$2'));
                  setResult(item.result);
                  setCalculated(true);
                  onToggleHistory();
                }}>
                  <span>{item.expression}</span><strong>= {item.result}</strong>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ConstructionCalculators() {
  const t = useT(calcI18n);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CategoryKey | 'all'>('all');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return CALCULATORS.filter((c) => (cat === 'all' || c.category === cat) && (!s || t(`names.${c.id}` as never).toLowerCase().includes(s)));
  }, [q, cat, t]);
  return (
    <div className="stack">
      <SearchField value={q} onChange={setQ} placeholder={t('search')} label={t('search')} />
      <Tabs label={t('title')} value={cat} onChange={setCat}
        options={[{ value: 'all', label: '∗' }, ...CATEGORIES.map((c) => ({ value: c, label: t(`categories.${c}` as never) }))]} />
      {list.length === 0 ? <EmptyState icon="search" title={t('noResults')} /> : (
        <ListGroup>
          {list.map((c) => <ListItem key={c.id} icon={iconOf(c.id)} title={t(`names.${c.id}` as never)} subtitle={t(`categories.${c.category}` as never)} chevron onPress={() => navigate('calcDetail', { id: c.id })} />)}
        </ListGroup>
      )}
    </div>
  );
}

function NotFound() {
  const tc = useT(common);
  return <Screen title={tc('error.notFound')}><EmptyState icon="warning" title={tc('error.notFound')} /></Screen>;
}

export function CalcDetail() {
  const { id } = useParams<'calcDetail'>();
  const def = findCalculator(id);
  return def ? <CalcForm def={def} /> : <NotFound />;
}

function CalcForm({ def }: { def: CalcDef }) {
  const t = useT(calcI18n);
  const unit = useUnit();
  const query = useQuery();
  const [raw, setRaw] = useState<Record<string, string>>(() => Object.fromEntries(def.inputs.map((f) => [f.id, query[f.id] ?? String(f.def)])));
  const [invalid, setInvalid] = useState<string[]>([]);
  const submit = () => {
    const parsed = parseInputs(def, raw);
    if (!parsed.ok) { setInvalid(parsed.invalid); return; }
    navigate('calcResult', { id: def.id }, { query: raw });
  };
  return (
    <Screen title={t(`names.${def.id}` as never)} footer={<Button block onClick={submit}>{t('calculate')}</Button>}>
      <div className="stack">
        {def.inputs.map((f) => (
          <NumberField key={f.id} label={t(`fields.${f.id}` as never)} unit={unit(f.unit)} value={raw[f.id] ?? ''}
            error={invalid.includes(f.id) ? t('invalid') : undefined}
            onChange={(v) => { setRaw((r) => ({ ...r, [f.id]: v })); setInvalid((x) => x.filter((i) => i !== f.id)); }} />
        ))}
        <Card tone="soft"><strong>{t('formula')}</strong><p>{def.formula}</p></Card>
      </div>
    </Screen>
  );
}

export function CalcResult() {
  const { id } = useParams<'calcResult'>();
  const def = findCalculator(id);
  return def ? <ResultView def={def} /> : <NotFound />;
}

function ResultView({ def }: { def: CalcDef }) {
  const t = useT(calcI18n);
  const unit = useUnit();
  const query = useQuery();
  const [busy, setBusy] = useState(false);
  const parsed = parseInputs(def, query);
  const outs = parsed.ok ? runCalculator(def, parsed.values) : null;
  const name = t(`names.${def.id}` as never);
  if (!parsed.ok || !outs) {
    return <Screen title={name}><EmptyState icon="warning" title={t('noValue')} action={<Button onClick={() => navigate('calcDetail', { id: def.id }, { query, replace: true })}>{t('recalculate')}</Button>} /></Screen>;
  }
  const values = parsed.values;
  const text = `${name}\n${outs.map((o) => `${t(`out.${o.key}` as never)}: ${formatOut(o, unit)}`).join('\n')}\n${t('formula')}: ${def.formula}`;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); } catch { toast.error(t('invalid')); } finally { setBusy(false); }
  };
  const save = () => run(() => calculationsRepo.create({
    projectId: null, calculatorId: def.id, title: name, inputs: values,
    result: Object.fromEntries(outs.map((o) => [o.key, o.value])),
  }), t('savedOk'));
  const main = def.estimate ? outs.find((o) => o.key === def.estimate) : undefined;
  const toEstimate = main && (() => run(() => addToEstimate(null, [{
    category: 'material', name, quantity: Math.round(main.value * 100) / 100, unit: unit(main.unit), unitPrice: null,
    source: { kind: 'calculation' },
  }]), t('addedEstimate')));
  return (
    <Screen title={t('result')} subtitle={name}>
      <div className="stack">
        {outs.map((o, i) => (
          <Card key={o.key} tone={i === outs.length - 1 ? 'primary' : 'default'}>
            <p className="text-muted">{t(`out.${o.key}` as never)}</p>
            <h2>{formatOut(o, unit)}</h2>
          </Card>
        ))}
        <Card tone="soft"><strong>{t('formula')}</strong><p>{def.formula}</p></Card>
        <ListGroup title={t('parameters')}>
          {def.inputs.map((f) => <ListItem key={f.id} title={t(`fields.${f.id}` as never)} trailing={`${formatNumber(values[f.id], 3)} ${unit(f.unit)}`} />)}
        </ListGroup>
        <Disclaimer kind="engineering" />
        <Button block icon="save" loading={busy} onClick={() => void save()}>{t('save')}</Button>
        {toEstimate && <Button block variant="secondary" icon="estimate" disabled={busy} onClick={() => void toEstimate()}>{t('addEstimate')}</Button>}
        <Button block variant="outline" icon="share" onClick={() => void shareText(text, name)}>{t('share')}</Button>
        <Button block variant="ghost" icon="refresh" onClick={() => navigate('calcDetail', { id: def.id }, { query })}>{t('recalculate')}</Button>
      </div>
    </Screen>
  );
}

export function SavedCalculations() {
  const t = useT(calcI18n);
  const tc = useT(common);
  const { data } = useLiveQuery(() => calculationsRepo.findAll(), [calculationsRepo]);
  const remove = async (c: Calculation) => {
    if (await confirmDialog({ title: tc('confirmDelete.title'), message: tc('confirmDelete.message', { name: c.title }), tone: 'danger', confirmLabel: tc('action.delete') })) {
      await calculationsRepo.delete(c.id);
      toast.success(tc('state.deleted'));
    }
  };
  const open = (c: Calculation) => {
    if (!findCalculator(c.calculatorId)) return;
    const query = Object.fromEntries(Object.entries(c.inputs).map(([k, v]) => [k, String(v ?? '')]));
    navigate('calcResult', { id: c.calculatorId }, { query });
  };
  return (
    <Screen title={t('saved')}>
      {!data ? <p>{tc('state.loading')}</p> : data.length === 0 ? <EmptyState icon="save" title={t('savedEmpty')} description={t('savedEmptyBody')} /> : (
        <ListGroup>
          {data.map((c) => (
            <ListItem key={c.id} icon={iconOf(c.calculatorId)} title={c.title} subtitle={formatDate(c.createdAt)} onPress={() => open(c)}
              trailing={<IconButton icon="trash" label={tc('action.delete')} onClick={(e) => { e.stopPropagation(); void remove(c); }} />} />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}
