// Offers the download for the visitor's own computer, turns the four sets of steps into tabs, and
// starts the demo. The page works without it: every download and all the steps are in the HTML.

const systems = {
  mac: { name: 'Mac', others: 'Mac' },
  windows: { name: 'Windows', others: 'Windows' },
  debian: { name: 'Linux', others: 'Ubuntu, Debian and Pop!_OS' },
  fedora: { name: 'Linux', others: 'Fedora' },
};
const ids = Object.keys(systems);

/** The visitor's system: one of `ids`, "phone" for phones and tablets, or undefined. */
function visitorSystem() {
  const agent = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod/.test(agent)) return 'phone';
  // An iPad says it's a Mac, but no Mac has a touch screen.
  if (/Macintosh/.test(agent)) return navigator.maxTouchPoints > 1 ? 'phone' : 'mac';
  if (/Windows/.test(agent)) return 'windows';
  if (/Fedora|Red Hat/.test(agent)) return 'fedora';
  if (/Linux/.test(agent)) return 'debian';
  return undefined;
}

const tab = (id) => document.getElementById(`tab-${id}`);

function select(id) {
  for (const each of ids) {
    const chosen = each === id;
    tab(each).setAttribute('aria-selected', String(chosen));
    tab(each).tabIndex = chosen ? 0 : -1;
    document.getElementById(each).hidden = !chosen;
  }
}

/** Shows the steps for the system named in the address, as in #windows. */
function followAddress() {
  const id = location.hash.slice(1);
  if (!ids.includes(id)) return;
  select(id);
  document.getElementById('download').scrollIntoView();
}

function makeTabs() {
  for (const id of ids) {
    const steps = document.getElementById(id);
    steps.setAttribute('role', 'tabpanel');
    steps.setAttribute('aria-labelledby', `tab-${id}`);
    tab(id).addEventListener('click', () => {
      select(id);
    });
    tab(id).addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      let next = step && ids[(ids.indexOf(id) + step + ids.length) % ids.length];
      if (event.key === 'Home') next = ids[0];
      if (event.key === 'End') next = ids.at(-1);
      if (!next) return;
      event.preventDefault();
      select(next);
      tab(next).focus();
    });
  }
  document.querySelector('.tabs').hidden = false;
}

/** "Also for Windows, Fedora…": every system but the visitor's, each a link to its steps. */
function listOthers(system) {
  const linux = ['debian', 'fedora'].includes(system);
  const others = ids.filter((id) => id !== system && !(linux && systems[id].name === 'Linux'));
  const parts = new Intl.ListFormat('en').formatToParts(others);
  const line = parts.map(({ type, value }) => {
    if (type === 'literal') return value;
    const link = document.createElement('a');
    link.href = `#${value}`;
    link.textContent = systems[value].others;
    return link;
  });
  document.getElementById('others').replaceChildren('Also for ', ...line, '.');
}

function offerDownload(system) {
  const button = document.getElementById('get');
  button.querySelector('span').textContent = `Download for ${systems[system].name}`;
  listOthers(system);
  // Which package a Linux computer needs is a guess, and Windows has the Microsoft Store's copy and
  // the setup program, so there the button shows the choices instead.
  if (system !== 'mac') {
    button.href = `#${system}`;
    return;
  }
  button.href = document.querySelector(`#${system} .file .button`).href;
  // The download starts by itself; meanwhile the page shows what to do with it.
  button.addEventListener('click', () => {
    select(system);
    document.getElementById('download').scrollIntoView();
  });
}

function offerToSend() {
  document.documentElement.classList.add('phone');
  const address = document.querySelector('link[rel=canonical]').href;
  const mail = document.querySelector('.get .send').href;
  for (const link of document.querySelectorAll('.send')) {
    link.href = mail;
    link.addEventListener('click', (event) => {
      if (!navigator.share) return;
      event.preventDefault();
      // Closing the share sheet without sending rejects, and needs nothing done.
      navigator.share({ title: 'Pagewright', url: address }).catch(() => undefined);
    });
  }
}

function setUpDemo() {
  const video = document.querySelector('.video video');
  const play = document.getElementById('play');
  video.controls = false;
  play.hidden = false;
  play.addEventListener('click', () => {
    play.hidden = true;
    video.controls = true;
    video.focus();
    void video.play();
  });
}

const system = visitorSystem();
makeTabs();
select(ids.includes(system) ? system : 'mac');
if (system === 'phone') offerToSend();
else if (system) offerDownload(system);
setUpDemo();
followAddress();
addEventListener('hashchange', followAddress);
