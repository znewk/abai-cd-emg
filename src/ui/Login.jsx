import { Field3D } from './Field3D.jsx';
import { Logo, Icon } from './icons.jsx';
import { Avatar } from './kit.jsx';
import { ROLES, ROLE_ORDER, TWINS, TWIN_ORDER } from '../data/catalog.js';
import { st, setRole } from '../state.js';
import { inboxFor } from '../data/works.js';
import { go } from '../router.js';

export function Login() {
  const s = st.value;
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
        <p class="lead">Пласт, скважины, добыча и наземная инфраструктура — в одной системе. Процессы связаны между собой: отклонение, решение и результат видят все участники.</p>
        <div class="twins">
          {TWIN_ORDER.map((t) => <div><b>{TWINS[t].name}</b><span>{TWINS[t].tag}</span></div>)}
        </div>
        <div class="foot">Пилот: месторождение Восточный Молдабек · НГДУ «Кайнармунайгаз»</div>
      </div>
      <div class="roles">
        <div class="hd">
          <h2>Вход в систему</h2>
          <p>Выберите роль — рабочий стол, задачи и модули зависят от роли.</p>
        </div>
        <div class="lst">
          {ROLE_ORDER.map((k) => {
            const n = inboxFor(s, k).length;
            const r = ROLES[k];
            return (
              <button class="role" onClick={() => { setRole(k); go('/'); }}>
                <Avatar role={k} s={40} />
                <div class="grow">
                  <b>{r.name}</b>
                  <div class="o">{r.org}</div>
                  <div class="d">{r.desc}</div>
                </div>
                {n > 0 && <span class="n">{n} {n === 1 ? 'поручение' : n < 5 ? 'поручения' : 'поручений'}</span>}
              </button>
            );
          })}
        </div>
        <div class="ft"><Icon n="user" s={15} />Вход в рабочем контуре — через корпоративную учётную запись (SSO)</div>
      </div>
    </div>
  );
}
