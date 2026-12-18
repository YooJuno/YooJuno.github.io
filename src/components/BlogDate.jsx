function BlogDate({ date }) {
  return <span className="post-date"><time dateTime={date}>{date.replaceAll('-', '.')}</time></span>
}

export default BlogDate
