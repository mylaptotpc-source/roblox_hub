const COMMUNITY_API = "https://rough-disk-d12d.mylaptotpc.workers.dev" + '/api/community/posts';
async function loadCommunityFeed() {
  const feed = document.getElementById('community-feed');
  if (!feed) return;
  try {
    const response = await fetch(COMMUNITY_API, {cache:'no-store'});
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const payload = await response.json();
    const posts = Array.isArray(payload.posts) ? payload.posts : [];
    feed.replaceChildren();
    if (!posts.length) {
      const empty = document.createElement('p');
      empty.className = 'status';
      empty.textContent = 'هنوز پستی در جامعه منتشر نشده است.';
      feed.append(empty);
      return;
    }
    posts.forEach(post => {
      const card = document.createElement('article');
      card.className = 'card';
      const heading = document.createElement('h3');
      heading.textContent = `${post.avatar || '👾'} ${post.username || 'بازیکن'}`;
      const body = document.createElement('p');
      body.textContent = post.body || '';
      const meta = document.createElement('div');
      meta.className = 'post-meta';
      meta.textContent = `پسندها: ${Number(post.likes || 0)}`;
      card.append(heading, body, meta);
      feed.append(card);
    });
  } catch (error) {
    feed.replaceChildren();
    const message = document.createElement('p');
    message.className = 'status';
    message.textContent = 'دریافت پست‌ها ممکن نشد. لطفاً بعداً دوباره تلاش کن.';
    feed.append(message);
    console.error('Loading Roblox Hub community failed:', error);
  }
}
document.addEventListener('DOMContentLoaded', loadCommunityFeed);
