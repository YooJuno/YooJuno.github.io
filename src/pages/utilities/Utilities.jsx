import ProjectIndex from '../../components/ProjectIndex'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { utilities } from '../../lib/utilities'

export default function Utilities() {
  useDocumentTitle()
  return <ProjectIndex title="유틸리티" entries={utilities} />
}
