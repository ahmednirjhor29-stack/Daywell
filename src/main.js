import { createClient } from '@supabase/supabase-js';
import './style.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
}) : null;
const storageKey = 'daywell-demo-v1';
const palettes = [
  { name: 'Cloud blue', color: '#78aee8' },
  { name: 'Lavender', color: '#a895e5' },
  { name: 'Sage', color: '#7fae98' },
  { name: 'Peach', color: '#e89c7f' },
  { name: 'Rose', color: '#dc8ea9' },
];
const moods = [
  { value: 'radiant', emoji: '☀️', label: 'Radiant' },
  { value: 'good', emoji: '🌤️', label: 'Good' },
  { value: 'okay', emoji: '☁️', label: 'Okay' },
  { value: 'low', emoji: '🌧️', label: 'Low' },
  { value: 'heavy', emoji: '🌙', label: 'Heavy' },
];
const storyKinds = [
  { value: 'achievement', label: 'A little win', emoji: '✦' },
  { value: 'memory', label: 'A memory', emoji: '♡' },
  { value: 'sad', label: 'A hard moment', emoji: '☁' },
];
const icon = (name) => `<span class="material-symbols-rounded" aria-hidden="true">${name}</span>`;
const today = new Date();
const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseDate = (value) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const defaultState = () => ({
  entries: {},
  stories: [],
  feedback: [],
  communityEntries: [],
  communityStories: [],
  communityAuthors: {},
  displayName: '',
  theme: palettes[0].color,
  selectedDate: isoDate(today),
});

let state = defaultState();
let user = null;
let passwordRecoveryActive = false;
let authReady = false;
let currentView = 'calendar';
let monthCursor = new Date(today.getFullYear(), today.getMonth(), 1);
let toastTimer;

const app = document.querySelector('#app');

function loadDemoState() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return defaultState();
  const parsed = JSON.parse(saved);
  return { ...defaultState(), ...parsed };
}

function saveDemoState() {
  if (supabase) return;
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function showToast(message, isError = false) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3000);
}

function selectedEntry() {
  return state.entries[state.selectedDate] || { gratitude: '', feeling: '', intentions: '', mood: '', media: [] };
}

function syncCommunityEntry(date, entry) {
  if (!supabase) return;
  const updated = { ...entry, user_id: user.id, entry_date: date, media: entry.media || [] };
  const index = state.communityEntries.findIndex((item) => item.user_id === user.id && item.entry_date === date);
  if (index === -1) state.communityEntries.push(updated);
  else state.communityEntries[index] = updated;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function formatLongDate(value) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(parseDate(value));
}

function formatMonth(date) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date);
}

function render() {
  if (supabase && !user) {
    renderAuth();
    return;
  }
  document.documentElement.style.setProperty('--accent', state.theme || palettes[0].color);
  const viewNames = { calendar: 'My calendar', stories: 'My stories', community: 'Community', feedback: 'Feedback' };
  app.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <a class="brand" href="#" data-action="go-calendar" aria-label="Daywell home">
          <span class="brand-mark">${icon('water_drop')}</span>
          <span class="brand-name">daywell</span>
        </a>
        <div class="side-label">YOUR SPACE</div>
        <nav class="side-nav" aria-label="Main navigation">
          <button class="nav-link ${currentView === 'calendar' ? 'active' : ''}" data-view="calendar" aria-label="My calendar">${icon('calendar_month')}<span>My calendar</span></button>
          <button class="nav-link ${currentView === 'stories' ? 'active' : ''}" data-view="stories" aria-label="My stories">${icon('auto_stories')}<span>My stories</span></button>
          <button class="nav-link ${currentView === 'community' ? 'active' : ''}" data-view="community" aria-label="Community">${icon('diversity_3')}<span>Community</span></button>
          <button class="nav-link ${currentView === 'feedback' ? 'active' : ''}" data-view="feedback" aria-label="Feedback">${icon('lightbulb')}<span>Feedback</span></button>
        </nav>
        <div class="sidebar-spacer"></div>
        <div class="side-note">
          <span class="note-sparkle">${icon('flare')}</span>
          <p>There is no right way<br />to feel today.</p>
        </div>
        <div class="profile-row">
          <div class="profile-avatar">${escapeHtml((user?.email || 'You').slice(0, 1).toUpperCase())}</div>
          <div class="profile-copy"><strong>${escapeHtml(state.displayName || 'Your journal')}</strong><span>${supabase ? 'Community member' : 'Saved on this device'}</span></div>
          <button class="icon-button profile-menu" data-action="settings" aria-label="Personalize your space" title="Personalize">${icon('tune')}</button>
        </div>
      </aside>
      <main class="main-content">
        <header class="topbar">
          <div class="mobile-brand"><span class="brand-mark">${icon('water_drop')}</span><span class="brand-name">daywell</span></div>
          <div class="breadcrumb">Your space <span>/</span> ${viewNames[currentView]}</div>
          <div class="topbar-actions">
            <button class="icon-button topbar-theme" data-action="settings" aria-label="Personalize your space" title="Personalize">${icon('palette')}</button>
            <span class="privacy-label">${supabase ? `${icon('groups')} Member-visible posts` : `${icon('lock')} Local demo`}</span>
            ${supabase ? `<button class="text-button" data-action="sign-out">Sign out</button>` : '<span class="demo-chip">DEMO</span>'}
          </div>
        </header>
        <nav class="mobile-nav" aria-label="Main navigation">
          <button class="nav-link ${currentView === 'calendar' ? 'active' : ''}" data-view="calendar" aria-label="Calendar">${icon('calendar_month')}<span>Calendar</span></button>
          <button class="nav-link ${currentView === 'stories' ? 'active' : ''}" data-view="stories" aria-label="Stories">${icon('auto_stories')}<span>Stories</span></button>
          <button class="nav-link ${currentView === 'community' ? 'active' : ''}" data-view="community" aria-label="Community">${icon('diversity_3')}<span>Community</span></button>
          <button class="nav-link ${currentView === 'feedback' ? 'active' : ''}" data-view="feedback" aria-label="Feedback">${icon('lightbulb')}<span>Feedback</span></button>
        </nav>
        <div class="page-content">${currentView === 'calendar' ? renderCalendarView() : currentView === 'stories' ? renderStoriesView() : currentView === 'community' ? renderCommunityView() : renderFeedbackView()}</div>
      </main>
      <div id="toast" class="toast" role="status" aria-live="polite"></div>
      <dialog id="settings-dialog" class="dialog">
        <form method="dialog" class="dialog-card" id="settings-form">
          <button class="dialog-close" aria-label="Close">${icon('close')}</button>
          <div class="eyebrow">MAKE IT YOURS</div>
          <h2>Your kind of calm</h2>
          <p class="dialog-description">Choose an accent for your journal. Your days are still yours, in every color.</p>
          <label class="field-label" for="display-name">Name shown to Daywell members</label>
          <div class="display-name-row"><input id="display-name" class="text-input" maxlength="32" value="${escapeHtml(state.displayName)}" placeholder="Your display name" /><button type="button" class="button button-primary" data-action="save-profile">Save name</button></div>
          <p class="name-privacy">Your email address is never shown to other members.</p>
          ${supabase ? `<div class="account-session"><span>${icon('verified_user')} Signed in as ${escapeHtml(user?.email || 'Daywell member')}. You’ll stay signed in on this device until you sign out.</span><div class="account-session-actions"><button type="button" class="button button-quiet" data-action="change-password">${icon('mail')} Change password by email</button><button type="button" class="button button-quiet" data-action="sign-out">${icon('logout')} Sign out</button></div></div>` : ''}
          <div class="palette-list">${palettes.map((palette) => `<button type="button" class="palette-choice ${state.theme === palette.color ? 'selected' : ''}" data-theme="${palette.color}" aria-label="${palette.name}" title="${palette.name}"><span style="--swatch:${palette.color}"></span>${palette.name}${state.theme === palette.color ? icon('check') : ''}</button>`).join('')}</div>
        </form>
      </dialog>
      <dialog id="story-dialog" class="dialog"><form class="dialog-card" id="story-form">
        <button type="button" class="dialog-close" data-action="close-story" aria-label="Close">${icon('close')}</button>
        <div class="eyebrow">A MOMENT TO KEEP</div><h2>Write your story</h2>
        <p class="dialog-description">The big moments and the small ones both belong here.</p>
        ${supabase ? `<div class="community-disclosure">${icon('groups')} Your story and any attachments will be visible to signed-in Daywell members.</div>` : ''}
        <label class="field-label" for="story-kind">This is...</label>
        <select id="story-kind" name="kind" class="select-input">${storyKinds.map((kind) => `<option value="${kind.value}">${kind.emoji}  ${kind.label}</option>`).join('')}</select>
        <label class="field-label" for="story-title">Give it a name</label>
        <input id="story-title" name="title" class="text-input" maxlength="100" placeholder="A small thing I'll remember..." required />
        <label class="field-label" for="story-body">Tell it your way</label>
        <textarea id="story-body" name="body" class="text-input story-textarea" maxlength="5000" placeholder="Write as much or as little as you like..." required></textarea>
        <label class="upload-zone compact-upload">${icon('attach_file')}<span>Add a photo, drawing, audio, or video</span><input id="story-files" type="file" accept="image/*,audio/*,video/*" multiple /></label>
        <div id="story-upload-list" class="upload-list"></div>
        <div class="dialog-actions"><button type="button" class="button button-quiet" data-action="close-story">Not now</button><button type="submit" class="button button-primary">Keep this story ${icon('arrow_forward')}</button></div>
      </form></dialog>
      <dialog id="feedback-dialog" class="dialog"><form class="dialog-card" id="feedback-form">
        <button type="button" class="dialog-close" data-action="close-feedback" aria-label="Close">${icon('close')}</button>
        <div class="eyebrow">HELP SHAPE DAYWELL</div><h2>Your thoughts matter</h2>
        <p class="dialog-description">What would make this space more helpful or more you?</p>
        <label class="field-label" for="feedback-kind">I have a...</label>
        <select id="feedback-kind" name="kind" class="select-input"><option value="idea">✨ New idea</option><option value="change">🛠️ Change suggestion</option><option value="note">💬 Something else</option></select>
        <label class="field-label" for="feedback-body">Tell us a little more</label>
        <textarea id="feedback-body" name="body" class="text-input story-textarea" maxlength="2000" placeholder="Your honest thoughts are welcome..." required></textarea>
        <div class="dialog-actions"><button type="button" class="button button-quiet" data-action="close-feedback">Cancel</button><button type="submit" class="button button-primary">Send feedback ${icon('arrow_forward')}</button></div>
      </form></dialog>
    </div>`;
  bindEvents();
}

function renderCalendarView() {
  const entry = selectedEntry();
  const monthStart = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1);
  const offset = (monthStart.getDay() + 6) % 7;
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - offset);
  const selected = parseDate(state.selectedDate);
  const monthCells = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    const key = isoDate(date);
    const data = state.entries[key];
    const hasStory = state.stories.some((story) => story.entry_date === key || story.entryDate === key);
    const hasEntry = data && (data.gratitude || data.feeling || data.intentions || data.mood || data.media?.length);
    return `<button class="day-cell ${date.getMonth() !== monthCursor.getMonth() ? 'outside-month' : ''} ${key === state.selectedDate ? 'selected' : ''} ${key === isoDate(today) ? 'today' : ''}" data-date="${key}" aria-label="${formatLongDate(key)}${data?.mood ? `, mood ${data.mood}` : ''}">
      <span class="day-number">${date.getDate()}</span>
      ${hasEntry ? `<span class="day-dot ${data.mood ? `mood-${escapeHtml(data.mood)}` : 'reflection-dot'}" title="Reflection saved"></span>` : hasStory ? '<span class="day-dot story-dot" title="Story saved"></span>' : ''}
    </button>`;
  }).join('');
  const savedDays = Object.keys(state.entries).filter((key) => key.startsWith(`${monthCursor.getFullYear()}-${String(monthCursor.getMonth() + 1).padStart(2, '0')}`)).length;
  return `
    <section class="welcome-row">
      <div><div class="eyebrow">A MOMENT FOR YOU</div><h1>Your days, <span>gently held.</span></h1><p class="welcome-copy">A little space to notice, remember, and just be.</p></div>
      <div class="streak-card"><span class="streak-icon">${icon('spa')}</span><div><strong>${savedDays} ${savedDays === 1 ? 'day' : 'days'} remembered</strong><span>Every small reflection counts</span></div></div>
    </section>
    ${!supabase ? '<div class="demo-banner"><span class="material-symbols-rounded">info</span><span>This is a local demo. Sign in with Supabase to share posts with Daywell members and upload online media.</span></div>' : ''}
    <div class="journal-layout">
      <section class="calendar-card">
        <div class="calendar-heading"><div><div class="eyebrow">YOUR MONTH</div><h2>${formatMonth(monthCursor)}</h2></div><div class="month-controls"><button class="icon-button" data-action="prev-month" aria-label="Previous month">${icon('chevron_left')}</button><button class="icon-button" data-action="next-month" aria-label="Next month">${icon('chevron_right')}</button></div></div>
        <div class="weekdays">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => `<span>${day}</span>`).join('')}</div>
        <div class="calendar-grid">${monthCells}</div>
        <div class="calendar-legend"><span><i class="legend-dot"></i> A day you checked in</span><span class="timezone-label">One day at a time</span></div>
      </section>
      <section class="day-card">
        <div class="day-card-top"><div><div class="eyebrow">YOUR PAGE FOR</div><h2>${escapeHtml(formatLongDate(state.selectedDate))}</h2></div><span class="day-sun">${icon('sunny')}</span></div>
        ${supabase ? `<div class="community-disclosure">${icon('groups')} Your daily reflections, mood, stories, and attachments are visible to signed-in Daywell members.</div>` : ''}
        <div class="mood-section"><div class="field-label">How are you arriving today?</div><div class="mood-picker">${moods.map((mood) => `<button type="button" class="mood-button ${entry.mood === mood.value ? 'chosen' : ''}" data-mood="${mood.value}" aria-pressed="${entry.mood === mood.value}"><span>${mood.emoji}</span><small>${mood.label}</small></button>`).join('')}</div></div>
        <form id="entry-form">
          <label class="reflection-field"><span class="field-title"><span class="field-symbol gratitude-symbol">${icon('favorite')}</span><span><strong>Today, I’m grateful for...</strong><small>It can be something wonderfully ordinary.</small></span></span><textarea name="gratitude" maxlength="2000" placeholder="The warm cup in my hands, a message from a friend...">${escapeHtml(entry.gratitude)}</textarea></label>
          <label class="reflection-field"><span class="field-title"><span class="field-symbol feeling-symbol">${icon('sentiment_satisfied')}</span><span><strong>Today, I’m feeling...</strong><small>There’s room for every feeling here.</small></span></span><textarea name="feeling" maxlength="2000" placeholder="A little hopeful, a little tired, and that's okay...">${escapeHtml(entry.feeling)}</textarea></label>
          <label class="reflection-field"><span class="field-title"><span class="field-symbol intention-symbol">${icon('flare')}</span><span><strong>Today, I want to...</strong><small>One gentle intention is enough.</small></span></span><textarea name="intentions" maxlength="2000" placeholder="Give myself permission to take it slowly...">${escapeHtml(entry.intentions)}</textarea></label>
          <div class="entry-media">${renderMedia(entry.media || [])}<label class="upload-zone">${icon('add_photo_alternate')}<span>Add a drawing, photo, audio, or video</span><span class="upload-hint">Up to 25 MB per file</span><input id="entry-files" type="file" accept="image/*,audio/*,video/*" multiple /></label></div>
          <div class="entry-actions"><span class="autosave-note">${supabase ? `${icon('groups')} Shared with members` : `${icon('lock')} Saved on this device`}</span><button type="submit" class="button button-primary">${icon('bookmark')} Save this day</button></div>
        </form>
        <div class="story-prompt"><span class="story-prompt-icon">${icon('auto_stories')}</span><div><strong>Something worth remembering?</strong><span>Keep a little win, memory, or hard moment.</span></div><button type="button" class="button button-soft" data-action="new-story">Write a story ${icon('arrow_forward')}</button></div>
        ${renderDayStories(state.selectedDate)}
      </section>
    </div>`;
}

function renderMedia(media) {
  if (!media.length) return '';
  return `<div class="media-grid">${media.map((item, index) => {
    const name = escapeHtml(item.name || item.file_name || 'Attached moment');
    if (item.url && (item.type || item.mime_type || '').startsWith('image/')) return `<figure class="media-item"><img src="${item.url}" alt="${name}" /><figcaption>${name}<button type="button" data-remove-media="${index}" aria-label="Remove ${name}">${icon('close')}</button></figcaption></figure>`;
    const audio = (item.type || item.mime_type || '').startsWith('audio/');
    if (item.url && audio) return `<div class="media-playback"><span>${icon('graphic_eq')} ${name}</span><audio controls src="${item.url}"></audio><button type="button" data-remove-media="${index}" aria-label="Remove ${name}">${icon('close')}</button></div>`;
    if (item.url && (item.type || item.mime_type || '').startsWith('video/')) return `<div class="media-video"><video controls preload="metadata" src="${item.url}"></video><div>${name}<button type="button" data-remove-media="${index}" aria-label="Remove ${name}">${icon('close')}</button></div></div>`;
    return `<div class="media-file"><span>${icon(audio ? 'graphic_eq' : 'movie')}</span><span>${name}</span><button type="button" data-remove-media="${index}" aria-label="Remove ${name}">${icon('close')}</button></div>`;
  }).join('')}</div>`;
}

function renderDayStories(date) {
  const stories = state.stories.filter((story) => (story.entry_date || story.entryDate) === date);
  if (!stories.length) return '';
  return `<div class="day-stories"><div class="section-kicker">STORIES FROM THIS DAY</div>${stories.map((story) => storyCard(story)).join('')}</div>`;
}

function storyCard(story) {
  const kind = storyKinds.find((item) => item.value === story.kind) || storyKinds[0];
  const media = story.media?.length ? `<div class="story-media">${story.media.map((item) => {
    const name = escapeHtml(item.name || item.file_name || 'Attached moment');
    const type = item.type || item.mime_type || '';
    if (item.url && type.startsWith('image/')) return `<img src="${item.url}" alt="${name}" />`;
    if (item.url && type.startsWith('audio/')) return `<audio controls src="${item.url}" aria-label="${name}"></audio>`;
    if (item.url && type.startsWith('video/')) return `<video controls preload="metadata" src="${item.url}" aria-label="${name}"></video>`;
    return `<span class="story-attachment">${icon('attach_file')} ${name}</span>`;
  }).join('')}</div>` : '';
  return `<article class="story-card"><div class="story-kind">${kind.emoji} ${kind.label}</div><h3>${escapeHtml(story.title)}</h3><p>${escapeHtml(story.body)}</p>${media}</article>`;
}

function renderStoriesView() {
  const sorted = [...state.stories].sort((a, b) => (b.entry_date || b.entryDate).localeCompare(a.entry_date || a.entryDate));
  return `<section class="subpage-heading"><div><div class="eyebrow">YOUR LITTLE ARCHIVE</div><h1>Stories that <span>make you, you.</span></h1><p>Wins, memories, and the hard days you made it through.</p></div><button class="button button-primary" data-action="new-story">${icon('add')} Write a story</button></section>
    ${supabase ? `<div class="community-disclosure">${icon('groups')} Your stories and attachments are visible to signed-in Daywell members.</div>` : ''}
    ${!sorted.length ? `<div class="empty-state"><span class="empty-icon">${icon('auto_stories')}</span><h2>Your stories will live here</h2><p>Every moment is worth keeping. Add your first little story whenever you’re ready.</p><button class="button button-primary" data-action="new-story">Write a story ${icon('arrow_forward')}</button></div>` : `<div class="stories-grid">${sorted.map((story) => `<article class="story-timeline"><div class="timeline-date">${escapeHtml(formatLongDate(story.entry_date || story.entryDate))}</div>${storyCard(story)}</article>`).join('')}</div>`}`;
}

function renderCommunityView() {
  const posts = [
    ...(supabase ? state.communityEntries : Object.entries(state.entries).map(([entry_date, entry]) => ({
      ...entry, entry_date, user_id: 'local', media: entry.media || [],
    })))
      .filter((entry) => entry.gratitude || entry.feeling || entry.intentions || entry.mood || entry.media?.length)
      .map((entry) => ({ ...entry, post_type: 'day' })),
    ...(supabase ? state.communityStories : state.stories).map((story) => ({ ...story, user_id: story.user_id || 'local', post_type: 'story' })),
  ].sort((a, b) => {
    const byDate = (b.entry_date || '').localeCompare(a.entry_date || '');
    return byDate || (b.created_at || '').localeCompare(a.created_at || '');
  });
  return `<section class="subpage-heading"><div><div class="eyebrow">DAYWELL, TOGETHER</div><h1>A little life, <span>shared.</span></h1><p>Gentle check-ins and stories from your Daywell community.</p></div></section>
    ${supabase ? `<div class="community-disclosure">${icon('groups')} Everyone signed in can read daily reflections, moods, stories, and their attachments. Email addresses stay private.</div>` : `<div class="demo-banner">${icon('info')}<span>Showing entries saved in this browser. Connect Supabase and sign in to share entries across your community.</span></div>`}
    ${posts.length ? `<div class="community-feed">${posts.map((post) => {
      const author = post.user_id === 'local' ? 'You' : state.communityAuthors[post.user_id] || 'Daywell member';
      const date = post.entry_date || post.entryDate;
      const initials = author.slice(0, 1).toUpperCase();
      if (post.post_type === 'story') {
        return `<article class="community-post"><div class="community-post-head"><span class="community-avatar">${escapeHtml(initials)}</span><div><strong>${escapeHtml(author)}</strong><span>shared a story</span></div><time>${escapeHtml(formatLongDate(date))}</time></div>${storyCard(post)}</article>`;
      }
      const mood = moods.find((item) => item.value === post.mood);
      const sections = [
        ['Grateful for', post.gratitude],
        ['Feeling', post.feeling],
        ['Intending', post.intentions],
      ].filter(([, text]) => text);
      return `<article class="community-post"><div class="community-post-head"><span class="community-avatar">${escapeHtml(initials)}</span><div><strong>${escapeHtml(author)}</strong><span>checked in${mood ? ` · ${mood.emoji} ${mood.label}` : ''}</span></div><time>${escapeHtml(formatLongDate(date))}</time></div>
        <div class="community-reflections">${sections.map(([label, text]) => `<section><strong>${label}</strong><p>${escapeHtml(text)}</p></section>`).join('')}</div>${renderCommunityMedia(post.media || [])}</article>`;
    }).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">${icon('diversity_3')}</span><h2>No shared moments yet</h2><p>When members write a daily reflection or story, it will appear here.</p></div>`}`;
}

function renderCommunityMedia(media) {
  if (!media.length) return '';
  return `<div class="community-media">${media.map((item) => {
    const name = escapeHtml(item.file_name || item.name || 'Shared moment');
    const type = item.mime_type || item.type || '';
    const url = escapeHtml(item.url || '#');
    if (item.url && type.startsWith('image/')) return `<figure><img src="${url}" alt="${name}" /><figcaption>${name}</figcaption></figure>`;
    if (item.url && type.startsWith('audio/')) return `<div class="community-audio"><span>${icon('graphic_eq')} ${name}</span><audio controls src="${url}"></audio></div>`;
    if (item.url && type.startsWith('video/')) return `<div class="community-video"><video controls preload="metadata" src="${url}"></video><span>${name}</span></div>`;
    return `<a class="community-file" href="${url}" target="_blank" rel="noopener noreferrer">${icon('attach_file')} ${name}</a>`;
  }).join('')}</div>`;
}

function renderFeedbackView() {
  return `<section class="subpage-heading"><div><div class="eyebrow">A SPACE THAT GROWS WITH YOU</div><h1>Help make this <span>feel like yours.</span></h1><p>Tell us what feels good, what’s missing, or what we can do better.</p></div></section>
    <div class="feedback-layout"><section class="feedback-intro"><span class="feedback-art">${icon('lightbulb')}</span><h2>Your voice helps this space grow.</h2><p>Have an idea for something to add? Something that could feel more thoughtful? We’d love to hear it.</p><button class="button button-primary" data-action="new-feedback">${icon('edit')} Share a thought</button></section>
    <section class="feedback-list"><div class="section-kicker">YOUR FEEDBACK NOTES · PRIVATE TO YOU</div>${state.feedback.length ? state.feedback.slice().reverse().map((item) => `<article class="feedback-item"><div><span class="feedback-kind">${item.kind === 'change' ? '🛠️ A change idea' : item.kind === 'note' ? '💬 A note' : '✨ A new idea'}</span><time>${escapeHtml(new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(item.created_at || item.createdAt)))}</time></div><p>${escapeHtml(item.body)}</p></article>`).join('') : `<div class="feedback-empty"><span>${icon('forum')}</span><p>Your feedback notes will show up here.</p></div>`}</section></div>`;
}

function renderAuth(message = '') {
  if (!supabase) {
    app.innerHTML = `<main class="auth-screen"><section class="auth-story"><a class="brand" href="#"><span class="brand-mark">${icon('water_drop')}</span><span class="brand-name">daywell</span></a><div class="auth-copy"><div class="eyebrow">A GENTLER KIND OF JOURNAL</div><h1>Make a little room<br />for <span>your whole self.</span></h1><p>A page for every day. Notice what matters, honour how you feel, and find connection in the moments we share.</p></div></section><section class="auth-panel"><div class="auth-form-wrap"><div class="eyebrow">ACCOUNT SETUP NEEDED</div><h2>Sign-in is not ready yet</h2><p class="auth-setup-message">Daywell needs its Supabase account service configured before anyone can access the journal. Ask the site owner to finish the setup.</p></div></section></main>`;
    return;
  }
  app.innerHTML = `<main class="auth-screen"><section class="auth-story"><a class="brand" href="#"><span class="brand-mark">${icon('water_drop')}</span><span class="brand-name">daywell</span></a><div class="auth-copy"><div class="eyebrow">A GENTLER KIND OF JOURNAL</div><h1>Make a little room<br />for <span>your whole self.</span></h1><p>A page for every day. Notice what matters, honour how you feel, and find connection in the moments we share.</p><div class="auth-quote"><span>“</span><p>You don’t have to have it all figured out. You just have to show up as you are.</p></div></div><div class="auth-art"><span class="art-sun"></span><span class="art-curve"></span><span class="art-flower">✿</span><span class="art-star">✦</span></div></section>
  <section class="auth-panel"><div class="auth-form-wrap"><div class="eyebrow">YOUR SPACE IS WAITING</div><h2 id="auth-title">Welcome back</h2><p id="auth-description">Sign in to pick up where you left off.</p><form id="auth-form"><div id="auth-name-wrap" hidden><label class="field-label" for="auth-name">Display name</label><input id="auth-name" name="display_name" type="text" class="text-input" maxlength="32" autocomplete="nickname" placeholder="What should members call you?" /></div><label class="field-label" for="auth-email">Email address</label><input id="auth-email" name="email" type="email" class="text-input" autocomplete="email" placeholder="you@example.com" required /><label class="field-label" for="auth-password">Password</label><input id="auth-password" name="password" type="password" class="text-input" autocomplete="current-password" minlength="8" placeholder="At least 8 characters" required /><button type="button" id="forgot-password" class="auth-link">Forgot password?</button><button type="button" id="resend-confirmation" class="auth-link" hidden>Resend confirmation email</button><p id="auth-message" class="auth-message">${escapeHtml(message)}</p><button type="submit" class="button button-primary auth-submit" id="auth-submit">Sign in ${icon('arrow_forward')}</button></form><p class="auth-switch"><span id="auth-switch-copy">New here?</span> <button type="button" id="auth-switch">Create an account</button></p><div class="auth-privacy">${icon('groups')} Members can see your posts; your email stays private.</div><p class="auth-session-note">${icon('verified_user')} You’ll stay signed in on this device until you sign out.</p></div></section><div id="toast" class="toast" role="status" aria-live="polite"></div></main>`;
  let mode = 'signin';
  document.querySelector('#auth-switch').addEventListener('click', () => {
    mode = mode === 'signin' ? 'signup' : 'signin';
    document.querySelector('#auth-title').textContent = mode === 'signin' ? 'Welcome back' : 'A space of your own';
    document.querySelector('#auth-description').textContent = mode === 'signin' ? 'Sign in to pick up where you left off.' : 'Choose a name and join your Daywell community.';
    document.querySelector('#auth-submit').innerHTML = `${mode === 'signin' ? 'Sign in' : 'Create my account'} ${icon('arrow_forward')}`;
    document.querySelector('#auth-switch-copy').textContent = mode === 'signin' ? 'New here?' : 'Already have a space?';
    document.querySelector('#auth-switch').textContent = mode === 'signin' ? 'Create an account' : 'Sign in instead';
    document.querySelector('#auth-password').autocomplete = mode === 'signin' ? 'current-password' : 'new-password';
    document.querySelector('#auth-name-wrap').hidden = mode !== 'signup';
    document.querySelector('#auth-name').required = mode === 'signup';
    document.querySelector('#forgot-password').hidden = mode !== 'signin';
    document.querySelector('#resend-confirmation').hidden = true;
    document.querySelector('#auth-message').textContent = '';
  });
  document.querySelector('#forgot-password').addEventListener('click', sendPasswordReset);
  document.querySelector('#resend-confirmation').addEventListener('click', resendSignupConfirmation);
  document.querySelector('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email'), password: form.get('password') };
    const displayName = String(form.get('display_name') || '').trim();
    if (mode === 'signup' && !displayName) {
      document.querySelector('#auth-message').textContent = 'Add a display name for your community profile.';
      return;
    }
    const submit = document.querySelector('#auth-submit');
    const message = document.querySelector('#auth-message');
    const originalLabel = submit.innerHTML;
    submit.disabled = true;
    submit.textContent = mode === 'signin' ? 'Signing in…' : 'Creating account…';
    try {
      const result = mode === 'signin'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp({
          ...credentials,
          options: {
            data: { display_name: displayName },
            emailRedirectTo: window.location.origin,
          },
        });
      if (result.error) {
        message.textContent = result.error.message;
        if (mode === 'signin' && (result.error.code === 'email_not_confirmed' || /email not confirmed/i.test(result.error.message))) {
          document.querySelector('#resend-confirmation').hidden = false;
        }
      } else if (mode === 'signup' && !result.data.session) {
        message.textContent = 'Check your email to confirm your account, then come back to sign in.';
        document.querySelector('#resend-confirmation').hidden = false;
      } else {
        user = result.data.user;
        await loadRemoteData();
      }
    } catch (error) {
      message.textContent = error.message || 'Could not connect. Check your connection and try again.';
    } finally {
      if (submit.isConnected) {
        submit.disabled = false;
        submit.innerHTML = originalLabel;
      }
    }
  });
}

async function resendSignupConfirmation() {
  const emailInput = document.querySelector('#auth-email');
  const email = emailInput.value.trim();
  const message = document.querySelector('#auth-message');
  const button = document.querySelector('#resend-confirmation');
  if (!email) {
    message.textContent = 'Enter the email address you used to sign up first.';
    emailInput.focus();
    return;
  }
  button.disabled = true;
  message.textContent = 'Sending confirmation email…';
  try {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    message.textContent = error
      ? error.message
      : 'Confirmation email sent. Check your inbox and spam folder.';
  } catch (error) {
    message.textContent = error.message || 'Could not resend the email. Try again in a moment.';
  } finally {
    button.disabled = false;
  }
}

async function sendPasswordReset() {
  const emailInput = document.querySelector('#auth-email');
  const message = document.querySelector('#auth-message');
  const email = emailInput.value.trim();
  if (!email) {
    message.textContent = 'Enter the email address you used to sign up first.';
    emailInput.focus();
    return;
  }
  const button = document.querySelector('#forgot-password');
  button.disabled = true;
  message.textContent = 'Sending password reset email…';
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    message.textContent = error
      ? error.message
      : 'If an account exists for that email, we sent a password reset link. Check your inbox.';
  } catch (error) {
    message.textContent = error.message || 'Could not send the email. Check your connection and try again.';
  } finally {
    button.disabled = false;
  }
}

function renderPasswordUpdate(message = '') {
  app.innerHTML = `<main class="auth-screen"><section class="auth-story"><a class="brand" href="#"><span class="brand-mark">${icon('water_drop')}</span><span class="brand-name">daywell</span></a><div class="auth-copy"><div class="eyebrow">A GENTLER KIND OF JOURNAL</div><h1>Make a little room<br />for <span>your whole self.</span></h1><p>Choose a new password to get back to your Daywell space.</p></div><div class="auth-art"><span class="art-sun"></span><span class="art-curve"></span><span class="art-flower">✿</span><span class="art-star">✦</span></div></section><section class="auth-panel"><div class="auth-form-wrap"><div class="eyebrow">PASSWORD RESET</div><h2>Choose a new password</h2><p>Use at least 8 characters.</p><form id="password-update-form"><label class="field-label" for="new-password">New password</label><input id="new-password" class="text-input" type="password" autocomplete="new-password" minlength="8" required /><label class="field-label" for="confirm-password">Confirm new password</label><input id="confirm-password" class="text-input" type="password" autocomplete="new-password" minlength="8" required /><p id="password-update-message" class="auth-message">${escapeHtml(message)}</p><button type="submit" id="password-update-submit" class="button button-primary auth-submit">Save new password ${icon('arrow_forward')}</button></form></div></section><div id="toast" class="toast" role="status" aria-live="polite"></div></main>`;
  app.querySelector('#password-update-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = app.querySelector('#new-password').value;
    const confirmation = app.querySelector('#confirm-password').value;
    const status = app.querySelector('#password-update-message');
    const submit = app.querySelector('#password-update-submit');
    if (password !== confirmation) {
      status.textContent = 'The passwords do not match.';
      return;
    }
    submit.disabled = true;
    submit.textContent = 'Saving password…';
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        status.textContent = error.message;
        submit.disabled = false;
        submit.innerHTML = `Save new password ${icon('arrow_forward')}`;
        return;
      }
      passwordRecoveryActive = false;
      status.textContent = 'Password updated. Opening your Daywell space…';
      user = (await supabase.auth.getUser()).data.user;
      await loadRemoteData();
      showToast('Your password has been changed.');
    } catch (error) {
      status.textContent = error.message || 'Could not update your password. Request a new reset link and try again.';
      submit.disabled = false;
      submit.innerHTML = `Save new password ${icon('arrow_forward')}`;
    }
  });
}

function bindEvents() {
  app.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
    currentView = button.dataset.view;
    render();
  }));
  app.querySelectorAll('[data-action]').forEach((button) => button.addEventListener('click', () => handleAction(button.dataset.action)));
  app.querySelectorAll('[data-date]').forEach((button) => button.addEventListener('click', () => {
    state.selectedDate = button.dataset.date;
    const date = parseDate(state.selectedDate);
    monthCursor = new Date(date.getFullYear(), date.getMonth(), 1);
    render();
  }));
  app.querySelectorAll('[data-mood]').forEach((button) => button.addEventListener('click', async () => {
    const entry = selectedEntry();
    entry.mood = entry.mood === button.dataset.mood ? '' : button.dataset.mood;
    state.entries[state.selectedDate] = entry;
    if (supabase) {
      const { error } = await supabase.from('day_entries').upsert({
        user_id: user.id, entry_date: state.selectedDate, gratitude: entry.gratitude || '',
        feeling: entry.feeling || '', intentions: entry.intentions || '', mood: entry.mood || null,
      }, { onConflict: 'user_id,entry_date' });
      if (error) showToast(`Your mood could not be saved: ${error.message}`, true);
      else syncCommunityEntry(state.selectedDate, entry);
    } else {
      saveDemoState();
    }
    app.querySelectorAll('[data-mood]').forEach((option) => {
      const selected = option.dataset.mood === entry.mood;
      option.classList.toggle('chosen', selected);
      option.setAttribute('aria-pressed', String(selected));
    });
    const calendarDay = app.querySelector(`[data-date="${state.selectedDate}"]`);
    if (entry.mood && calendarDay && !calendarDay.querySelector('.day-dot')) {
      const dot = document.createElement('span');
      dot.className = 'day-dot';
      dot.title = 'Reflection saved';
      calendarDay.append(dot);
    } else if (!entry.mood && !entry.gratitude && !entry.feeling && !entry.intentions && !entry.media?.length) {
      calendarDay?.querySelector('.day-dot')?.remove();
    }
  }));
  app.querySelectorAll('[data-theme]').forEach((button) => button.addEventListener('click', () => setTheme(button.dataset.theme)));
  app.querySelectorAll('[data-remove-media]').forEach((button) => button.addEventListener('click', () => removeMedia(Number(button.dataset.removeMedia))));
  const entryForm = app.querySelector('#entry-form');
  if (entryForm) {
    entryForm.addEventListener('submit', saveEntry);
    app.querySelector('#entry-files').addEventListener('change', addEntryMedia);
  }
  const storyFiles = app.querySelector('#story-files');
  if (storyFiles) storyFiles.addEventListener('change', showStoryUploadList);
  const storyForm = app.querySelector('#story-form');
  if (storyForm) storyForm.addEventListener('submit', saveStory);
  const feedbackForm = app.querySelector('#feedback-form');
  if (feedbackForm) feedbackForm.addEventListener('submit', saveFeedback);
}

function handleAction(action) {
  if (action === 'prev-month' || action === 'next-month') {
    monthCursor.setMonth(monthCursor.getMonth() + (action === 'prev-month' ? -1 : 1));
    render();
  } else if (action === 'new-story') {
    document.querySelector('#story-dialog').showModal();
  } else if (action === 'new-feedback') {
    document.querySelector('#feedback-dialog').showModal();
  } else if (action === 'settings') {
    document.querySelector('#settings-dialog').showModal();
  } else if (action === 'save-profile') {
    saveDisplayName();
  } else if (action === 'close-story') {
    document.querySelector('#story-dialog').close();
  } else if (action === 'close-feedback') {
    document.querySelector('#feedback-dialog').close();
  } else if (action === 'sign-out') {
    signOut();
  } else if (action === 'change-password') {
    sendAccountPasswordReset();
  } else if (action === 'go-calendar') {
    currentView = 'calendar';
    render();
  }
}

async function signOut() {
  if (!supabase) return;
  const buttons = app.querySelectorAll('[data-action="sign-out"]');
  buttons.forEach((button) => { button.disabled = true; button.textContent = 'Signing out…'; });
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) {
    buttons.forEach((button) => { button.disabled = false; button.textContent = 'Sign out'; });
    showToast(`Could not sign out: ${error.message}`, true);
    return;
  }
  user = null;
  state = defaultState();
  render();
}

async function sendAccountPasswordReset() {
  if (!user?.email) {
    showToast('No email address is connected to this account.', true);
    return;
  }
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: window.location.origin });
    if (error) showToast(`Could not send the password email: ${error.message}`, true);
    else showToast(`Password reset link sent to ${user.email}.`);
  } catch (error) {
    showToast(error.message || 'Could not send the password email. Try again.', true);
  }
}

async function saveDisplayName() {
  const displayName = app.querySelector('#display-name')?.value.trim();
  if (!displayName) {
    showToast('Enter a display name first.', true);
    return;
  }
  if (supabase) {
    const { error } = await supabase.from('profiles').update({ display_name: displayName }).eq('id', user.id);
    if (error) {
      showToast(`Your display name could not be saved: ${error.message}`, true);
      return;
    }
  }
  state.displayName = displayName;
  if (user) state.communityAuthors[user.id] = displayName;
  saveDemoState();
  render();
  showToast('Your display name has been updated.');
}

function setTheme(color) {
  state.theme = color;
  document.documentElement.style.setProperty('--accent', color);
  saveDemoState();
  if (supabase) {
    supabase.from('user_settings').upsert({ user_id: user.id, accent_color: color }).then(({ error }) => {
      if (error) showToast(`Could not save your color: ${error.message}`, true);
    });
  }
  render();
  document.querySelector('#settings-dialog')?.showModal();
}

async function saveEntry(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const previous = selectedEntry();
  const entry = {
    ...previous,
    gratitude: form.get('gratitude').trim(),
    feeling: form.get('feeling').trim(),
    intentions: form.get('intentions').trim(),
    updated_at: new Date().toISOString(),
  };
  if (supabase) {
    const { error } = await supabase.from('day_entries').upsert({
      user_id: user.id, entry_date: state.selectedDate, gratitude: entry.gratitude,
      feeling: entry.feeling, intentions: entry.intentions, mood: entry.mood || null,
    }, { onConflict: 'user_id,entry_date' });
    if (error) { showToast(`Your day could not be saved: ${error.message}`, true); return; }
  }
  state.entries[state.selectedDate] = entry;
  syncCommunityEntry(state.selectedDate, entry);
  saveDemoState();
  render();
  showToast('Your day is safely tucked away.');
}

async function addEntryMedia(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (!files.length) return;
  try {
    const uploadIssues = [];
    const validFiles = files.filter((file) => {
      if (!file.type.startsWith('image/') && !file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
        uploadIssues.push(`${file.name} is not an image, audio, or video file`);
        return false;
      }
      if (file.size > (supabase ? 25 * 1024 * 1024 : 350 * 1024)) {
        uploadIssues.push(`${file.name} exceeds the ${supabase ? '25 MB' : '350 KB demo'} limit`);
        return false;
      }
      return true;
    });
    if (!validFiles.length) {
      showToast(uploadIssues.join('; '), true);
      return;
    }
    const entry = selectedEntry();
    const mediaCountBefore = entry.media?.length || 0;
    const form = new FormData(app.querySelector('#entry-form'));
    entry.gratitude = form.get('gratitude').trim();
    entry.feeling = form.get('feeling').trim();
    entry.intentions = form.get('intentions').trim();
    if (supabase) {
      const { error } = await supabase.from('day_entries').upsert({
        user_id: user.id, entry_date: state.selectedDate, gratitude: entry.gratitude,
        feeling: entry.feeling, intentions: entry.intentions, mood: entry.mood || null,
      }, { onConflict: 'user_id,entry_date' });
      if (error) { showToast(`Your day could not be saved before uploading: ${error.message}`, true); return; }
      syncCommunityEntry(state.selectedDate, entry);
    }
    for (const file of validFiles) {
      if (supabase) {
        const path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`;
        const { error: uploadError } = await supabase.storage.from('journal-media').upload(path, file, { contentType: file.type, upsert: false });
        if (uploadError) { uploadIssues.push(`${file.name}: ${uploadError.message}`); continue; }
        const { data: row, error: insertError } = await supabase.from('media_assets').insert({
          user_id: user.id, entry_date: state.selectedDate, object_path: path,
          file_name: file.name, mime_type: file.type, size_bytes: file.size, category: 'reflection',
        }).select().single();
        if (insertError) {
          const { error: cleanupError } = await supabase.storage.from('journal-media').remove([path]);
          uploadIssues.push(`${file.name}: ${insertError.message}${cleanupError ? `; cleanup also failed: ${cleanupError.message}` : ''}`);
          continue;
        }
        const { data: signed, error: signingError } = await supabase.storage.from('journal-media').createSignedUrl(path, 3600);
        if (signingError) uploadIssues.push(`${file.name}: preview link could not be created: ${signingError.message}`);
        entry.media = [...(entry.media || []), { ...row, url: signed?.signedUrl }];
      } else {
        if (file.size > 350 * 1024) { showToast(`${file.name}: demo uploads are limited to 350 KB; connect Supabase for full-size media.`, true); continue; }
        entry.media = [...(entry.media || []), { name: file.name, type: file.type, url: file.type.startsWith('image/') ? await toDataUrl(file) : '', demo: true }];
      }
      state.entries[state.selectedDate] = entry;
      syncCommunityEntry(state.selectedDate, entry);
      saveDemoState();
    }
    render();
    const addedCount = (state.entries[state.selectedDate]?.media?.length || 0) - mediaCountBefore;
    showToast(uploadIssues.length ? `${addedCount} attachment${addedCount === 1 ? '' : 's'} added. ${uploadIssues.join('; ')}` : `${addedCount} attachment${addedCount === 1 ? '' : 's'} added.`);
  } catch (error) {
    showToast(`Could not attach media: ${error.message}`, true);
  }
}

function toDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function removeMedia(index) {
  const entry = selectedEntry();
  const item = entry.media[index];
  if (!item) return;
  if (supabase && item.object_path) {
    const { error: removeError } = await supabase.storage.from('journal-media').remove([item.object_path]);
    if (removeError) { showToast(`The file could not be removed: ${removeError.message}`, true); return; }
    const { error } = await supabase.from('media_assets').delete().eq('id', item.id).eq('user_id', user.id);
    if (error) { showToast(`Attachment record could not be removed: ${error.message}`, true); return; }
  }
  entry.media.splice(index, 1);
  state.entries[state.selectedDate] = entry;
  syncCommunityEntry(state.selectedDate, entry);
  saveDemoState();
  render();
}

function showStoryUploadList(event) {
  const files = Array.from(event.target.files || []);
  document.querySelector('#story-upload-list').innerHTML = files.map((file) => `<span class="file-chip">${icon('attach_file')}${escapeHtml(file.name)}</span>`).join('');
}

async function saveStory(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const files = Array.from(document.querySelector('#story-files').files || []);
  const story = {
    kind: form.get('kind'), title: form.get('title').trim(), body: form.get('body').trim(),
    entry_date: state.selectedDate, created_at: new Date().toISOString(),
  };
  if (supabase) {
    const { data, error } = await supabase.from('stories').insert({ ...story, user_id: user.id }).select().single();
    if (error) { showToast(`Your story could not be saved: ${error.message}`, true); return; }
    story.id = data.id;
  } else {
    story.id = crypto.randomUUID();
  }
  story.media = [];
  const uploadFailures = [];
  for (const file of files) {
    if (!file.type.startsWith('image/') && !file.type.startsWith('audio/') && !file.type.startsWith('video/')) {
      uploadFailures.push(`${file.name} is not an image, audio, or video file`);
      continue;
    }
    if (file.size > (supabase ? 25 * 1024 * 1024 : 350 * 1024)) {
      uploadFailures.push(`${file.name} exceeds the ${supabase ? '25 MB' : '350 KB demo'} limit`);
      continue;
    }
    if (supabase) {
      const path = `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, '_')}`;
      const { error: uploadError } = await supabase.storage.from('journal-media').upload(path, file, { contentType: file.type });
      if (uploadError) { uploadFailures.push(`${file.name}: ${uploadError.message}`); continue; }
      const { data: row, error } = await supabase.from('media_assets').insert({
        user_id: user.id, entry_date: state.selectedDate, story_id: story.id,
        object_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size, category: 'story',
      }).select().single();
      if (error) {
        const { error: cleanupError } = await supabase.storage.from('journal-media').remove([path]);
        uploadFailures.push(`${file.name}: ${error.message}${cleanupError ? `; cleanup also failed: ${cleanupError.message}` : ''}`);
        continue;
      }
      const { data: signed, error: signingError } = await supabase.storage.from('journal-media').createSignedUrl(path, 3600);
      if (signingError) uploadFailures.push(`${file.name}: preview link could not be created: ${signingError.message}`);
      story.media.push({ ...row, url: signed?.signedUrl });
    } else {
      story.media.push({ name: file.name, type: file.type, url: await toDataUrl(file), demo: true });
    }
  }
  if (!supabase) {
    state.stories.push(story);
    saveDemoState();
  } else {
    state.stories.unshift(story);
    state.communityStories.unshift({ ...story, user_id: user.id });
  }
  document.querySelector('#story-dialog').close();
  render();
  showToast(uploadFailures.length ? `Story saved. Attachment issue: ${uploadFailures.join('; ')}` : 'Your story has been kept.', uploadFailures.length > 0);
}

async function saveFeedback(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const note = { kind: form.get('kind'), body: form.get('body').trim(), created_at: new Date().toISOString() };
  if (supabase) {
    const { data, error } = await supabase.from('feedback').insert({ ...note, user_id: user.id }).select().single();
    if (error) { showToast(`Feedback could not be sent: ${error.message}`, true); return; }
    state.feedback.push(data);
  } else {
    state.feedback.push(note);
    saveDemoState();
  }
  document.querySelector('#feedback-dialog').close();
  render();
  showToast('Thanks for helping Daywell grow.');
}

async function loadRemoteData() {
  const [entriesResult, storiesResult, mediaResult, feedbackResult, settingsResult, profilesResult] = await Promise.all([
    supabase.from('day_entries').select('*').order('entry_date', { ascending: false }),
    supabase.from('stories').select('*').order('entry_date', { ascending: false }),
    supabase.from('media_assets').select('*').order('created_at'),
    supabase.from('feedback').select('*').order('created_at'),
    supabase.from('user_settings').select('accent_color').maybeSingle(),
    supabase.from('profiles').select('id,display_name'),
  ]);
  const failed = [entriesResult, storiesResult, mediaResult, feedbackResult, settingsResult, profilesResult].find((result) => result.error);
  if (failed) {
    renderAuth(`Could not load Daywell: ${failed.error.message}. Check that the latest Supabase schema is installed.`);
    return;
  }
  state = defaultState();
  state.communityAuthors = Object.fromEntries(profilesResult.data.map((profile) => [profile.id, profile.display_name]));
  state.displayName = state.communityAuthors[user.id] || user.user_metadata?.display_name || 'Daywell member';
  state.communityAuthors[user.id] = state.displayName;
  state.communityEntries = entriesResult.data.map((row) => ({ ...row, media: [] }));
  for (const row of state.communityEntries.filter((entry) => entry.user_id === user.id)) {
    state.entries[row.entry_date] = { ...row, media: [] };
  }
  state.communityStories = storiesResult.data.map((story) => ({ ...story, media: [] }));
  state.stories = state.communityStories
    .filter((story) => story.user_id === user.id)
    .map((story) => ({ ...story, media: [] }));
  const communityEntriesByDate = new Map(state.communityEntries.map((entry) => [`${entry.user_id}:${entry.entry_date}`, entry]));
  const communityStoriesById = new Map(state.communityStories.map((story) => [story.id, story]));
  const storyById = new Map(state.stories.map((story) => [story.id, story]));
  const mediaIssues = [];
  for (const asset of mediaResult.data) {
    const { data, error } = await supabase.storage.from('journal-media').createSignedUrl(asset.object_path, 3600);
    if (error) mediaIssues.push(`${asset.file_name}: ${error.message}`);
    const item = { ...asset, url: data?.signedUrl };
    if (asset.story_id) {
      communityStoriesById.get(asset.story_id)?.media.push(item);
      storyById.get(asset.story_id)?.media.push(item);
    } else {
      communityEntriesByDate.get(`${asset.user_id}:${asset.entry_date}`)?.media.push(item);
      if (asset.user_id === user.id) state.entries[asset.entry_date]?.media.push(item);
    }
  }
  state.feedback = feedbackResult.data;
  state.theme = settingsResult.data?.accent_color || palettes[0].color;
  render();
  if (mediaIssues.length) showToast(`Some media could not be opened: ${mediaIssues.join('; ')}`, true);
}

async function initialize() {
  if (!supabase) {
    renderAuth();
    return;
  }
  renderAuth();
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      passwordRecoveryActive = true;
      user = session?.user || null;
      renderPasswordUpdate();
      return;
    }
    if (event === 'INITIAL_SESSION' || !authReady) return;
    user = session?.user || null;
    if (user) loadRemoteData();
    else {
      state = defaultState();
      renderAuth();
    }
  });
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    renderAuth(`Could not start your session: ${error.message}`);
    return;
  }
  authReady = true;
  if (passwordRecoveryActive) {
    renderPasswordUpdate();
    return;
  }
  user = data.session?.user || null;
  if (user) await loadRemoteData();
  else renderAuth();
}

initialize();
