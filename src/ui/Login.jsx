import { useState } from 'preact/hooks';
import { Field3D } from './Field3D.jsx';
import { Logo, Icon } from './icons.jsx';
import { Avatar } from './kit.jsx';
import { ROLES, ROLE_ORDER, TWINS, TWIN_ORDER } from '../data/catalog.js';
import { st, setRole } from '../state.js';
import { inboxFor } from '../data/works.js';
import { go } from '../router.js';

import { TextField, Button } from '@mui/material';
// Демонстрационные учётные записи по ролям
const ACC = { cio: 'cio.emg', dzo: 'dep.emg', ngdu: 'ngdu.kmg', kmg: 'kmg.corp', kmgi: 'kmgi.expert', contractor: 'contractor', pi: 'pi.project' };
const PASS = 'demo2026';

export function Login() {
  const s = st.value;
  const [login, setLogin] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const enter = (k) => { setRole(k); go('/'); };
  const submit = (e) => {
    e.preventDefault();
    const k = Object.keys(ACC).find((x) => ACC[x] === login.trim().toLowerCase());
    if (!login.trim() || !pass) { setErr('Введите логин и пароль'); return; }
    if (!k || pass !== PASS) { setErr('Неверный логин или пароль'); return; }
    enter(k);
  };
  return (
    <div class="login">
      <div class="scene">
        <Field3D theme="dark" autoRotate interactive={false} legend={false} hint={false} height="100%" mode="overview" style={{ borderRadius: 0 }} />
      </div>
      <div class="veil" />
      <div class="left">
        <div class="row" style={{ gap: 12 }}>
          <Logo s={40} />
          <div><b style={{ color: '#fff', fontSize: 16 }}>ABAI · ЦД Актива</b><div class="xs" style={{ color: '#9fb4da' }}>АО НК «КазМунайГаз» · Upstream</div></div>
        </div>
        <h1>Цифровой двойник актива<br /><em>АО «Эмбамунайгаз»</em></h1>
        <p class="lead">Управление добычей от потенциала актива: недобор к плану разложен по причинам и владельцам, каждое отклонение доведено до решения, исполнения и подтверждённого эффекта, а проверенные эффекты формируют план.</p>
        <div class="twins">
          {[['Потери', 'потенциал → потери → факт'], ['Отклонения', 'причина → решение → эффект'], ['Ресурсы', 'бригады, ГНО, закачка'], ['План', 'месяц, БП 2027, программа ГТМ']].map(([a, b]) => <div><b>{a}</b><span>{b}</span></div>)}
        </div>
        <div class="foot">Пилот: месторождение Восточный Молдабек · НГДУ «Кайнармунайгаз»</div>
      </div>
      <div class="roles">
        <form class="loginform" onSubmit={submit}>
          <h2>Вход в систему</h2>
          <p>ИС «Цифровой двойник актива» · АО «Эмбамунайгаз»</p>
          <TextField label="Логин" value={login} error={!!err} onChange={(e) => { setLogin(e.target.value); setErr(''); }} autoComplete="username" fullWidth sx={{ mt: 1 }} />
          <TextField label="Пароль" type="password" value={pass} error={!!err} helperText={err || ' '} onChange={(e) => { setPass(e.target.value); setErr(''); }} autoComplete="current-password" fullWidth sx={{ mt: 2 }} />
          <Button type="submit" variant="contained" size="large" fullWidth sx={{ mt: 1 }}>Войти</Button>
          <div class="sso"><Icon n="user" s={15} />В рабочем контуре вход через корпоративную учётную запись (SSO)</div>
        </form>
        <div class="demohd"><b>Демонстрационные учётные записи</b><span>пароль <code>{PASS}</code> · нажмите, чтобы подставить</span></div>
        <div class="lst">
          {ROLE_ORDER.map((k) => {
            const n = inboxFor(s, k).length;
            const r = ROLES[k];
            return (
              <button class={`role ${login === ACC[k] ? 'on' : ''}`} onClick={() => { setLogin(ACC[k]); setPass(PASS); setErr(''); }} onDblClick={() => enter(k)}>
                <Avatar role={k} s={36} />
                <div class="grow">
                  <b>{r.name}</b>
                  <div class="o"><code>{ACC[k]}</code> · {r.org.split('·')[0].trim()}</div>
                </div>
                {n > 0 && <span class="n">{n} {n === 1 ? 'поручение' : n < 5 ? 'поручения' : 'поручений'}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
