import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  CONDUCTORS,
  DROP_LIMIT_BRANCH_PCT,
  DROP_LIMIT_TOTAL_PCT,
  checkPositive,
  checkPowerFactor,
  collectChecks,
  currentFromPower,
  formatNumber,
  voltageDrop,
} from './calc';
import type { ConductorMaterial, PhaseSystem, VoltageDropResult } from './calc';
import { ChoiceGroup, NumberField, OrientativeNote, ResultList, focusFirstInvalid } from './ToolFields';

type LoadMode = 'corriente' | 'potencia';
type FieldName = 'voltage' | 'current' | 'power' | 'pf' | 'length';

interface Computed {
  result: VoltageDropResult;
  currentA: number;
  system: PhaseSystem;
  material: ConductorMaterial;
  size: string;
  lengthM: number;
}

export default function VoltageDropCalculator() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [system, setSystem] = useState<PhaseSystem>('mono');
  const [mode, setMode] = useState<LoadMode>('corriente');
  const [material, setMaterial] = useState<ConductorMaterial>('cobre');
  const [size, setSize] = useState('12 AWG');
  const [values, setValues] = useState<Record<FieldName, string>>({
    voltage: '',
    current: '',
    power: '',
    pf: '0,9',
    length: '',
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [computed, setComputed] = useState<Computed | null>(null);

  const set = (name: FieldName) => (v: string) => setValues((prev) => ({ ...prev, [name]: v }));

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const base = collectChecks({
      voltage: checkPositive(values.voltage, 'la tensión'),
      length: checkPositive(values.length, 'la longitud'),
    });
    const load =
      mode === 'corriente'
        ? collectChecks({ current: checkPositive(values.current, 'la corriente') })
        : collectChecks({ power: checkPositive(values.power, 'la potencia'), pf: checkPowerFactor(values.pf) });
    if (!base.ok || !load.ok) {
      setErrors({ ...(base.ok ? {} : base.errors), ...(load.ok ? {} : load.errors) });
      setComputed(null);
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setErrors({});
    const { voltage: voltageV, length: lengthM } = base.values;
    const lv: Partial<Record<'current' | 'power' | 'pf', number>> = load.values;
    const currentA =
      lv.current !== undefined ? lv.current : currentFromPower(system, lv.power ?? 0, voltageV, lv.pf ?? 0);
    const result = voltageDrop({ system, voltageV, currentA, lengthM, material, size });
    setComputed({ result, currentA, system, material, size, lengthM });
  }

  const r = computed?.result;

  return (
    <form ref={formRef} className="tools-form" noValidate onSubmit={onSubmit} aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="tools-section-title">
        Caída de tensión
      </h2>
      <p className="tools-intro">
        Estima la caída de tensión de un circuito con la resistencia del conductor a 75 °C. Usa la longitud de un solo
        sentido (del tablero a la carga).
      </p>

      <div className="tools-grid">
        <ChoiceGroup
          name={`${uid}-system`}
          legend="Sistema"
          value={system}
          onChange={setSystem}
          options={[
            { value: 'mono', label: 'Monofásico' },
            { value: 'tri', label: 'Trifásico' },
          ]}
        />
        <ChoiceGroup
          name={`${uid}-mode`}
          legend="Dato de la carga"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'corriente', label: 'Corriente (A)' },
            { value: 'potencia', label: 'Potencia (W)' },
          ]}
        />
        <NumberField
          id={`${uid}-voltage`}
          label={system === 'tri' ? 'Tensión entre líneas' : 'Tensión'}
          unit="V"
          hint={system === 'tri' ? 'Ejemplo: 208, 220 o 440' : 'Ejemplo: 120 o 240'}
          value={values.voltage}
          onChange={set('voltage')}
          error={errors.voltage}
        />
        {mode === 'corriente' ? (
          <NumberField
            id={`${uid}-current`}
            label="Corriente de la carga"
            unit="A"
            value={values.current}
            onChange={set('current')}
            error={errors.current}
          />
        ) : (
          <>
            <NumberField
              id={`${uid}-power`}
              label="Potencia activa"
              unit="W"
              value={values.power}
              onChange={set('power')}
              error={errors.power}
            />
            <NumberField
              id={`${uid}-pf`}
              label="Factor de potencia"
              hint="Entre 0 y 1, por ejemplo 0,9"
              value={values.pf}
              onChange={set('pf')}
              error={errors.pf}
            />
          </>
        )}
        <NumberField
          id={`${uid}-length`}
          label="Longitud del circuito"
          unit="m"
          hint="Distancia de un solo sentido"
          value={values.length}
          onChange={set('length')}
          error={errors.length}
        />
        <ChoiceGroup
          name={`${uid}-material`}
          legend="Material del conductor"
          value={material}
          onChange={setMaterial}
          options={[
            { value: 'cobre', label: 'Cobre' },
            { value: 'aluminio', label: 'Aluminio' },
          ]}
        />
        <div className="field tools-field">
          <label className="field-label" htmlFor={`${uid}-size`}>
            Calibre del conductor
          </label>
          <select id={`${uid}-size`} className="select" value={size} onChange={(e) => setSize(e.target.value)}>
            {CONDUCTORS.map((c) => (
              <option key={c.size} value={c.size}>
                {c.size}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="tools-actions">
        <button type="submit" className="btn btn-primary">
          Calcular caída de tensión
        </button>
      </div>

      <div className="tools-output" role="status" aria-live="polite" aria-atomic="true">
        {computed && r && (
          <div className="card tools-result-card">
            <h3 className="tools-result-title">Resultado</h3>
            <ResultList
              rows={[
                { label: 'Caída de tensión', value: `${formatNumber(r.dropV)} V`, main: true },
                { label: 'Caída porcentual', value: `${formatNumber(r.dropPct)} %`, main: true },
                { label: 'Tensión estimada en la carga', value: `${formatNumber(r.loadVoltageV)} V` },
                { label: 'Corriente usada', value: `${formatNumber(computed.currentA)} A` },
                {
                  label: 'Resistencia del conductor (75 °C)',
                  value: `${formatNumber(r.ohmPerKm, 4)} Ω/km · ${computed.size} ${computed.material}`,
                },
              ]}
            />
            <p className={`tools-verdict${r.exceedsBranch ? ' is-warn' : ' is-ok'}`}>
              {r.exceedsBranch ? (
                <AlertTriangle size={18} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={18} aria-hidden="true" />
              )}
              <span>
                {r.exceedsTotal
                  ? `Supera el ${DROP_LIMIT_TOTAL_PCT} % que se recomienda como máximo total (alimentador más ramal). Considera un calibre mayor o acortar el recorrido.`
                  : r.exceedsBranch
                    ? `Supera el ${DROP_LIMIT_BRANCH_PCT} % que se recomienda para un circuito ramal, aunque está por debajo del ${DROP_LIMIT_TOTAL_PCT} % total.`
                    : `Está dentro del ${DROP_LIMIT_BRANCH_PCT} % que se recomienda para un circuito ramal.`}
              </span>
            </p>
            <OrientativeNote>
              Resultado orientativo: usa solo la resistencia en corriente continua (sin reactancia), y los límites de{' '}
              {DROP_LIMIT_BRANCH_PCT} % y {DROP_LIMIT_TOTAL_PCT} % son una recomendación usual, no un requisito.
            </OrientativeNote>
          </div>
        )}
      </div>
    </form>
  );
}
