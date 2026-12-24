// 旅のきっぷの画面。きっぷを、さいころの色・走るときのきらきら・出発の音と取りかえて使う
import { equip, equippedGoods, exchangeTicket, TICKET_GOODS, TICKET_KINDS, tickets } from '../../save/tickets.js';
import { setHorn, sfx } from '../../sound/effects.js';
import { $, $$, ruby } from '../dom.js';
import { handleClicks, redrawInPlace, showScreen, topBar } from './screen-base.js';

function goodsStyle({ bg, dot, colors }) {
  if (bg) return `background:${bg};color:${dot}`;
  if (colors) return `background:linear-gradient(135deg, ${colors.join(', ')})`;
  return '';
}

const costLabel = (cost) => `🎫 ${cost}まい`;

function goodsButton(goods, owned) {
  const isOwned = owned.have[goods.id];
  const isEquipped = owned.on[goods.k] === goods.id;
  const canChoose = isOwned || owned.n >= goods.cost;
  let label = costLabel(goods.cost);
  if (isOwned) label = 'つける';
  if (isEquipped) label = '✓ つけて いる';
  const classes = `${isOwned ? 'have' : ''} ${isEquipped ? 'on' : ''}`;
  return [
    `<button data-g="${goods.id}" class="${classes}" ${canChoose ? '' : 'disabled'}>`,
    `<i style="${goodsStyle(goods)}">${goods.icon}</i><b>${goods.name}</b><small>${label}</small></button>`,
  ].join('');
}

function ticketsHTML() {
  const owned = tickets();
  const shelves = Object.entries(TICKET_KINDS).map(([kind, [icon, name]]) => {
    const buttons = TICKET_GOODS.filter((goods) => goods.k === kind).map((goods) => goodsButton(goods, owned));
    return `<h2 class="hd">${icon} ${name}</h2><div class="tixL">${buttons.join('')}</div>`;
  });
  const count = `<div class="tixN"><b>${owned.n}</b>まい もって いる<small>さいごまで {遊|あそ}ぶと もらえる。お金では 買えないよ</small></div>`;
  return ruby(`${topBar('🎫 {旅|たび}の きっぷ')}${count}${shelves.join('')}`);
}

// まだ持っていないものは、2回押すと取りかえる。1回目は確かめる文を出すだけ
function askToExchange(screen, button) {
  for (const asked of $$('[data-sure]', screen)) {
    const { cost } = TICKET_GOODS.find(({ id }) => id === asked.dataset.g);
    delete asked.dataset.sure;
    asked.classList.remove('sure');
    $('small', asked).textContent = costLabel(cost);
  }
  button.dataset.sure = 1;
  $('small', button).textContent = 'とりかえる？';
  button.classList.add('sure');
}

export function showTickets(go) {
  const screen = showScreen('', 'solid');
  const draw = () => {
    screen.innerHTML = ticketsHTML();
  };
  draw();

  const chooseGoods = (button) => {
    const goods = TICKET_GOODS.find(({ id }) => id === button.dataset.g);
    if (tickets().have[goods.id]) {
      equip(goods.k, goods.id);
    } else if (button.dataset.sure) {
      exchangeTicket(goods.id);
      sfx.star();
    } else {
      askToExchange(screen, button);
      return;
    }
    const horn = equippedGoods('horn');
    setHorn(horn?.id);
    if (goods.k === 'horn' && horn) sfx.whistle();
    redrawInPlace(screen, draw);
  };
  handleClicks(screen, { '[data-go]': () => go('title'), '[data-g]': chooseGoods });
}
