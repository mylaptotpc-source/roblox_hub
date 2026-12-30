const API_BASE = "https://rough-disk-d12d.mylaptotpc.workers.dev";
function makeNewsCard(item) {
  const card = document.createElement('article');
  card.className = 'card';
  const title = document.createElement('h2');
  title.textContent = item.title || 'خبر بدون عنوان';
  const body = document.createElement('p');
  body.textContent = item.body || '';
  card.append(title);
  if (item.image && /^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(item.image)) {
    const img = document.createElement('img');
    img.className = 'news-image';
    img.src = item.image;
    img.alt = item.title ? `تصویر خبر: ${item.title}` : 'تصویر خبر روبلاکس';
    img.loading = 'lazy';
    card.append(img);
  }
  card.append(body);
  if (item.date) {
    const date = document.createElement('div');
    date.className = 'post-meta';
    date.textContent = `تاریخ انتشار: ${item.date}`;
    card.append(date);
  }
  return card;
}
async function loadNews() {
  const list = document.getElementById('news-list');
  if (!list) return;
  try {
    const response = await fetch(`${API_BASE}/api/news`, {cache:'no-store'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    const items = Array.isArray(data.news) ? data.news : [];
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'status';
      empty.textContent = 'هنوز خبری منتشر نشده است.';
      list.append(empty);
      return;
    }
    items.forEach(item => list.append(makeNewsCard(item)));
  } catch (error) {
    list.replaceChildren();
    const message = document.createElement('p');
    message.className = 'status';
    message.textContent = 'دریافت خبرها ممکن نشد. لطفاً بعداً دوباره تلاش کن.';
    list.append(message);
    console.error('Loading Roblox Hub news failed:', error);
  }
}
document.addEventListener('DOMContentLoaded', loadNews);
