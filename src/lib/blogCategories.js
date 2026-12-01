export const BLOG_CATEGORIES = [
  'Perception',
  'Reconstruction',
  'Planning',
  'Control',
  '시스템 통합',
  '프로그래밍',
  '웹·보안',
  '개발 환경·배포',
  '트레이딩',
]

export const normalizeBlogCategory = value => {
  if (value === 'reconstruction') return 'Reconstruction'
  const category = value === '로보틱스' ? '시스템 통합' : value
  return BLOG_CATEGORIES.includes(category) ? category : ''
}
