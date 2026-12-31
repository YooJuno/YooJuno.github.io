// Apply the same spelling rules to the query, post metadata and body.
const normalize = value => value.normalize('NFKC').toLowerCase()
  .replace(/([23])\s*차원/g, '$1d')
  .replace(/라이다/g, 'lidar')
  .replace(/카메라/g, 'camera')
  .replace(/비주얼\s*슬램|visual[\s_-]*slam|vslam/g, 'visualslam')
  .replace(/슬램/g, 'slam')
  .replace(/센터\s*포인트|center[\s_-]*point/g, 'centerpoint')
  .replace(/키스\s*아이씨피|kiss[\s_-]*icp/g, 'kissicp')
  .replace(/지면\s*(?:분할|분리)|ground[\s_-]*segmentation/g, 'groundsegmentation')
  .replace(/객체\s*(?:인식|검출|탐지)|object[\s_-]*detection/g, 'objectdetection')
  .replace(/포인트\s*클라우드|점군|point[\s_-]*cloud/g, 'pointcloud')
  .replace(/오도메트리/g, 'odometry')
  .replace(/루프\s*클로저/g, 'loop closure')
  .replace(/포[즈드]\s*그래프|pose[\s_-]*graph/g, 'pose graph')
  .replace(/[\s_‐‑‒–—-]+/gu, ' ').trim()

const compact = value => normalize(value).replaceAll(' ', '')

export function indexPosts(posts, bodies) {
  return posts.map(post => ({
    post,
    title: compact(post.title),
    // Keep field boundaries so unrelated words in adjacent fields cannot join.
    metadata: [post.slug, ...post.tags, post.summary, post.category].map(compact).join('\n'),
    body: compact(bodies?.[post.slug] || ''),
  }))
}

export function searchPosts(index, query, category = '') {
  const normalized = normalize(query)
  const phrase = normalized.replaceAll(' ', '')
  const terms = normalized.split(' ')
  const results = []
  for (const { post, title, metadata, body } of index) {
    if (category && category !== post.category) continue
    let rank
    if (!phrase || title === phrase || title.startsWith(phrase + '(')) rank = 0
    else if (title.startsWith(phrase)) rank = 1
    else if (title.includes(phrase)) rank = 2
    else if (terms.every(term => title.includes(term))) rank = 3
    else if (metadata.includes(phrase)) rank = 4
    else if (body.includes(phrase)) rank = 5
    else if (terms.every(term => title.includes(term) || metadata.includes(term) || body.includes(term))) rank = 6
    else continue
    results.push({ post, rank })
  }
  return results.sort((a, b) => a.rank - b.rank).map(result => result.post)
}
