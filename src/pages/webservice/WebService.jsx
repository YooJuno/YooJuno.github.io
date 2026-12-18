import ProjectIndex from '../../components/ProjectIndex'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import { webServices } from '../../lib/webServices'

export default function WebService() {
  useDocumentTitle()
  return <ProjectIndex title="웹서비스" entries={webServices} />
}
