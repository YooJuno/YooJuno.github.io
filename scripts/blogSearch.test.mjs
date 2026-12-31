import assert from 'node:assert/strict'
import test from 'node:test'
import { indexPosts, searchPosts } from '../src/lib/blogSearch.js'

const posts = [
  { slug: 'test', title: '센서 비교', tags: [], summary: '센서 동기화', category: '시스템 통합' },
  { slug: 'practice', title: 'Visual SLAM 실습', tags: ['Camera'], summary: 'EuRoC', category: 'Perception' },
  { slug: 'visual', title: 'Visual SLAM', tags: ['Odometry'], summary: '루프 클로저', category: 'Perception' },
  { slug: 'kiss', title: 'KISS-ICP', tags: ['LiDAR'], summary: 'Registration', category: 'Perception' },
  { slug: 'ground', title: 'Ground Segmentation', tags: ['LiDAR'], summary: 'Patchwork++', category: 'Perception' },
]
const index = indexPosts(posts, { test: 'Visual SLAM. 라이다와 카메라를 보정한다.' })
const find = (q, category) => searchPosts(index, q, category).map(item => item.slug)

test('title matches come before body matches regardless of spacing or case', () => {
  for (const query of ['Visual SLAM', 'visualSLAM', '비주얼 슬램', 'VSLAM']) {
    assert.deepEqual(find(query), ['visual', 'practice', 'test'])
  }
  for (const query of ['KISS-ICP', 'Kiss ICP', 'kiss_icp', 'kiss–icp']) {
    assert.deepEqual(find(query), ['kiss'])
  }
})

test('Korean input, mixed terms, punctuation and categories', () => {
  assert.deepEqual(find('라이다'.normalize('NFD')), find('LiDAR'))
  assert.deepEqual(find('지면 분할'), ['ground'])
  assert.deepEqual(find('lidar 카메라'), ['test'])
  assert.deepEqual(find('LiDAR', 'Perception'), ['kiss', 'ground'])
  assert.deepEqual(find('Patchwork++'), ['ground'])
  assert.deepEqual(find('없는단어'), [])
  assert.deepEqual(find('  '), posts.map(item => item.slug))
})

test('metadata remains searchable without the body index', () => {
  const metadata = indexPosts(posts)
  assert.deepEqual(searchPosts(metadata, '카메라'), [posts[1]])
  assert.deepEqual(searchPosts(metadata, '지면분할'), [posts[4]])
})

test('Pose Graph and its Korean spellings work in tags and body text', () => {
  const guide = { ...posts[2], tags: ['Pose Graph'] }
  const guideIndex = indexPosts([guide, posts[1]], { practice: '포즈 그래프 최적화' })
  for (const query of ['Pose Graph', 'pose-graph', '포즈그래프', '포즈 그래프', '포드그래프']) {
    assert.deepEqual(searchPosts(guideIndex, query), [guide, posts[1]])
  }
  assert.deepEqual(searchPosts(guideIndex, '포드그래프 최적화'), [posts[1]])
})
