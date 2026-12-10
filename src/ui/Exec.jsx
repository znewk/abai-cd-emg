// Выполнение поручения: подписание ЭЦП (для решений и актов) и ход обработки в системах —
// пользователь видит, что делает система после его действия и какой получен результат.
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Stack, Typography, LinearProgress, TextField, MenuItem, CircularProgress } from '@mui/material';
import { Mui } from './mui.jsx';
import { Icon } from './icons.jsx';
import { EngChip, FileChip, runOfAct, signOfAct } from './stepkit.jsx';
import { WORKS } from '../data/works.js';
import { ROLES } from '../data/catalog.js';
import { role } from '../state.js';

export const job = signal(null);

// Запуск: подпись (если нужна) → ход обработки → выполнение поручения
export function startExec({ wid, aid, done }) {
  const sign = signOfAct(wid, aid);
  job.value = { wid, aid, done, phase: sign ? 'sign' : 'run', sign, steps: runOfAct(wid, aid) };
}

function SignStep({ j }) {
  const [cert, setCert] = useState('c1');
  const [busy, setBusy] = useState(false);
  const r = ROLES[role.value];
  const go = () => { setBusy(true); setTimeout(() => { job.value = { ...j, phase: 'run' }; }, 900); };
  return (
    <>
      <DialogTitle sx={{ pb: 1 }}><Stack direction="row" spacing={1.25} alignItems="center"><Icon n="check" s={18} c="var(--accent)" /><span>Подписание ЭЦП</span></Stack></DialogTitle>
      <DialogContent dividers className="sign-dialog">
        <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 1 }}>Подписываемые документы</Typography>
        <Stack spacing={0.75} alignItems="flex-start" sx={{ mb: 2 }}>{j.sign.map((d) => <FileChip name={d} />)}</Stack>
        <Stack direction="row" spacing={1.5}>
          <TextField select size="small" label="Сертификат" value={cert} onChange={(e) => setCert(e.target.value)} sx={{ flex: 1 }}>
            <MenuItem value="c1">НУЦ РК · {r?.name} · действителен до 12.2027</MenuItem>
          </TextField>
          <TextField size="small" label="PIN" type="password" value="123456" sx={{ width: 120 }} />
        </Stack>
        {busy && <LinearProgress sx={{ mt: 2 }} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { job.value = null; }} disabled={busy}>Отмена</Button>
        <Button variant="contained" disableElevation onClick={go} disabled={busy} className="sign-go">{busy ? 'Подписание…' : 'Подписать'}</Button>
      </DialogActions>
    </>
  );
}

function RunStep({ j }) {
  const [i, setI] = useState(0);
  const n = j.steps.length;
  useEffect(() => {
    if (i < n) { const t = setTimeout(() => setI(i + 1), j.steps[i].long ? 1400 : 750); return () => clearTimeout(t); }
    const t = setTimeout(() => { job.value = null; j.done(); }, 700);
    return () => clearTimeout(t);
  }, [i]);
  return (
    <>
      <DialogTitle sx={{ pb: 1 }}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.05em' }}>{i < n ? 'Выполняется' : 'Готово'}</Typography>
        <Typography sx={{ fontSize: 17, fontWeight: 650 }}>{WORKS[j.wid].acts[j.aid].title}</Typography>
      </DialogTitle>
      <DialogContent dividers className="exec-dialog">
        <LinearProgress variant="determinate" value={(Math.min(i, n) / n) * 100} sx={{ mb: 2, height: 6, borderRadius: 9 }} />
        <Stack spacing={1.25}>
          {j.steps.map((x, k) => (
            <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ opacity: k > i ? 0.4 : 1, transition: 'opacity .2s' }}>
              <Box sx={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, mt: '1px' }}>
                {k < i ? <Box sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: 'success.main', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="check" s={12} c="#fff" w={3} /></Box>
                  : k === i ? <CircularProgress size={18} thickness={5} /> : <Box sx={{ width: 10, height: 10, borderRadius: '50%', border: '2px solid var(--line3)' }} />}
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center">
                  <Typography sx={{ fontSize: 14, fontWeight: k === i ? 650 : 550 }}>{x.t}</Typography>
                  {(x.eng || []).map(([e, t]) => <EngChip k={e} t={t} />)}
                </Stack>
                {k < i && x.d && <Typography sx={{ fontSize: 13, color: x.tone === 'ok' ? 'success.dark' : 'text.secondary', mt: 0.25 }}>{x.d}</Typography>}
                {k < i && x.doc && <Box sx={{ mt: 0.75 }}><FileChip name={x.doc} auto /></Box>}
              </Box>
            </Stack>
          ))}
        </Stack>
      </DialogContent>
    </>
  );
}

export function ExecDialog() {
  const j = job.value;
  if (!j) return null;
  return (
    <Mui>
      <Dialog open maxWidth="sm" fullWidth onClose={() => {}}>
        {j.phase === 'sign' ? <SignStep j={j} /> : <RunStep j={j} />}
      </Dialog>
    </Mui>
  );
}
