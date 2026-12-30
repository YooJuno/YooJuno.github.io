import { markings, pedestrians, truck } from './mobius-pipeline.json'
import '../../styles/pages/mobius-pipeline.css'

function Box({ bounds: [left, top, right, bottom], id }) {
  return (
    <g>
      <rect x={left} y={top} width={right - left} height={bottom - top}
        fill="none" stroke={id ? '#ffbd4c' : '#45e1ff'} strokeWidth="2"
        strokeDasharray={id ? '6 3' : undefined} vectorEffect="non-scaling-stroke" />
      {id && <text x={(left + right) / 2} y={top - (bottom - top) * .07}
        fontSize={(bottom - top) * .15}>#{id}</text>}
    </g>
  )
}

function Camera({ scene, front }) {
  return (
    <svg viewBox={front ? '654 960 309 206' : '375 590 630 420'} role="img" aria-label={front
      ? '전방 픽업트럭에서 겹치는 카메라 검출과 LiDAR 박스 #23'
      : '왼쪽 출입문의 #26과 오른쪽 보행자의 #4 중 #4만 카메라 검출과 일치'}>
      <image href={front ? '/content/images/utilities/mobius/front.jpg' : '/content/images/utilities/mobius/front-left.jpg'}
        width={front ? 1550 : 2048} height={front ? 2048 : 1550} />
      <Box bounds={scene.cameraBox} />
      {scene.boxes.map(box => <Box key={box.id} id={box.id} bounds={box.projectedBox} />)}
    </svg>
  )
}

// Round caps draw the scan as points without creating a DOM node per return.
function dots(points) {
  return points.map(([x, y]) => 'M' + x + ' ' + y + 'h0').join('')
}

function Cloud({ scene }) {
  return (
    <svg viewBox="0 0 600 400" role="img"
      aria-label={scene.boxes.map(box => '#' + box.id + ' 안의 LiDAR 점 ' + box.points.length + '개').join(', ')}>
      <g fill="none" strokeLinecap="round">
        <path d={dots(scene.context)} stroke="#8cabc9" strokeWidth="3.4" />
        {scene.boxes.map(({ id, points, corners }) => (
          <g key={id} stroke="#ffae30" strokeWidth="3">
            <path d={dots(points)} stroke="#ffe4a0" strokeWidth="5.5" />
            <polygon points={corners.slice(0, 4).join(' ')} />
            <polygon points={corners.slice(4).join(' ')} />
            {corners.slice(0, 4).map(([x, y], i) => (
              <line key={i} x1={x} y1={y} x2={corners[i + 4][0]} y2={corners[i + 4][1]} />
            ))}
            <text x={corners.reduce((sum, point) => sum + point[0], 0) / corners.length}
              y={Math.min(...corners.map(point => point[1])) - 15} fontSize="40">#{id}</text>
          </g>
        ))}
      </g>
    </svg>
  )
}

function Detection({ scene, front = false, model, mode, children }) {
  return (
    <div className="mp-detection">
      <div>
        <Camera scene={scene} front={front} />
        <p>{front ? '전방' : '좌전방'} · YOLOX-s {scene.cameraScore.toFixed(3)}</p>
      </div>
      <div>
        <Cloud scene={scene} />
        <p>{scene.boxes.map(box => '#' + box.id + ' ' + box.points.length + '점').join(' · ')}</p>
      </div>
      <div className="mp-result">
        <h3>{model} <span>{mode}</span></h3>
        {children}
      </div>
    </div>
  )
}

function Observation({ box, children }) {
  return (
    <p><strong>#{box.id}</strong> {box.range.toFixed(1)}m · LiDAR {box.score.toFixed(3)} · IoU {(box.iou * 100).toFixed(1)}%<br />{children}</p>
  )
}

export default function MobiusPipeline() {
  const person = pedestrians.boxes.find(box => box.id === 4)
  const doorway = pedestrians.boxes.find(box => box.id === 26)
  const vehicle = truck.boxes[0]
  return (
    <figure className="mp">
      <p className="mp-input">Argoverse 2 · 145번째 프레임(14.40초) · 카메라 4대 · LiDAR 99,643점</p>
      <div className="mp-head" aria-hidden="true">
        <span>카메라 영상</span><span>LiDAR 점군</span><span>융합 결과</span>
      </div>
      <div className="mp-key"><span>카메라 검출</span><span>영상에 투영한 LiDAR 박스</span></div>
      <Detection scene={pedestrians} model="CenterPoint tiny" mode="145번 단일 프레임">
        <Observation box={person}>두 박스가 30% 이상 겹쳐 같은 보행자로 연결했습니다.</Observation>
        <Observation box={doorway}>출입문 쪽 박스는 카메라가 찾은 보행자와 거의 겹치지 않습니다. LiDAR 점수가 0.35를 넘어 단독 검출로 남았습니다.</Observation>
      </Detection>
      <Detection scene={truck} front model="TransFusion" mode="144 → 145번 연속 재생">
        <Observation box={vehicle}>LiDAR 점수는 0.35보다 낮지만 카메라에서도 같은 픽업트럭을 검출했습니다. 두 결과를 합쳐 이전 프레임부터 추적하던 차량의 위치를 갱신했습니다.</Observation>
      </Detection>
      <div className="mp-road">
        <svg viewBox="300 918 960 344" role="img" aria-label="전방 영상에서 추출한 노면 표시 후보 두 곳의 윤곽">
          <image href="/content/images/utilities/mobius/front.jpg" width="1550" height="2048" />
          {markings.map((outline, i) => (
            <polygon key={i} points={outline.join(' ')} fill="#24efbb" fillOpacity=".48"
              stroke="#1bffca" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="mp-result">
          <h3>노면 표시 <span>YOLOP</span></h3>
          <p>전방 영상에서 노면 표시 후보 두 곳을 찾았습니다. 왼쪽 영역에 투영된 LiDAR 점 110개와 오른쪽의 58개로 각 영역의 위치를 추정합니다.</p>
        </div>
      </div>
      <figcaption>
        <details>
          <summary>센서 융합 기준과 처리 시간</summary>
          <p>실선은 카메라가 검출한 2D 박스입니다. 점선은 3D 박스의 꼭짓점 8개를 영상에 투영한 뒤 모두 포함하도록 그린 사각형입니다. 두 사각형의 교집합 면적을 합집합 면적으로 나눈 값이 IoU입니다.</p>
          <p>Standard 설정에서는 카메라 점수가 0.50 이상인 박스만 사용합니다. 객체 종류가 같고 IoU가 30% 이상이면 카메라별로 일대일 연결합니다. LiDAR 점수가 0.15 이상 0.35 미만인 박스는 카메라와 연결됐을 때만 유지합니다.</p>
          <p>145번 프레임 처리 시간은 CenterPoint tiny 단일 실행에서 1.97초(카메라 915ms, LiDAR 1,550ms), TransFusion 연속 재생에서 2.62초(카메라 697ms, LiDAR 2,584ms)였습니다. 카메라(OpenVINO GPU)와 LiDAR(CPU)는 병렬로 실행했습니다.</p>
          <p>그림은 Möbius에서 실행한 결과입니다. 박스 바깥의 점은 일부만 표시했습니다. 공식 라벨은 검출이 끝난 뒤 평가에만 사용했습니다.</p>
        </details>
        <small><a href="https://www.argoverse.org/av2.html">Argoverse 2 Sensor · Wilson 외</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a></small>
      </figcaption>
    </figure>
  )
}
