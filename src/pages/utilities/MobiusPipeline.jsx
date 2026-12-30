import { useState } from 'react'
import { examples, markings } from './mobius-pipeline.json'
import '../../styles/pages/mobius-pipeline.css'

const runs = {
  single: {
    mode: '145번 단일 프레임', model: 'CenterPoint tiny',
    cameraMs: 915, lidarMs: 1550, duration: '1.97',
  },
  sequence: {
    mode: '144 → 145번 연속 재생', model: 'TransFusion',
    cameraMs: 697, lidarMs: 2584, duration: '2.62',
  },
}

const cases = {
  4: {
    name: '보행자 #4', run: runs.single,
    decision: distance => `차에서 ${distance} 떨어진 보행자입니다. 어깨부터 발끝까지 두 박스가 거의 포개집니다.`,
    check: '공식 라벨은 #4에서 0.44m, #26에서 1.23m 떨어져 있습니다. 더 가까운 #4를 정검출로 셌습니다.',
  },
  26: {
    name: '보행자 #26', run: runs.single,
    decision: distance => `LiDAR가 ${distance} 거리에 잡은 박스는 출입문에 걸쳐 있습니다. 옆 사람과는 가장자리만 겹칩니다.`,
    check: 'LiDAR 점수가 단독 검출 기준인 0.35를 넘어 박스가 남았습니다. 이 자리에 대응하는 보행자 라벨은 없어 오검출로 셌습니다.',
  },
  23: {
    name: '차량 #23', run: runs.sequence,
    decision: distance => `전방 ${distance}에 있는 픽업트럭입니다. LiDAR 점수는 0.35보다 낮지만 카메라에서도 같은 차를 찾았습니다.`,
    check: '두 박스가 30% 이상 겹쳐 검출을 유지했습니다. 표시된 거리는 144번 프레임의 관측과 연결해 추적한 값입니다.',
  },
}

function Box({ bounds: [left, top, right, bottom], projected }) {
  return (
    <rect x={left} y={top} width={right - left} height={bottom - top}
      fill="none" stroke={projected ? '#ffbd4c' : '#45e1ff'} strokeWidth="2.5"
      strokeDasharray={projected ? '6 3' : undefined} vectorEffect="non-scaling-stroke" />
  )
}

function Camera({ sample, fusion = false }) {
  const front = sample.id === 23
  const crop = front ? (fusion ? '707 985 207 170' : '624 979 376 188')
    : (fusion ? '474 635 417 354' : '340 635 718 359')
  return (
    <svg viewBox={crop} role="img" aria-label={fusion
      ? '카메라 검출은 하늘색 실선, 영상에 투영한 LiDAR 박스는 주황색 점선'
      : front ? '전방 카메라가 검출한 차량' : '왼쪽 전방 카메라가 검출한 가게 앞 보행자'}>
      <image href={front ? '/content/images/utilities/mobius/front.jpg' : '/content/images/utilities/mobius/front-left.jpg'}
        width={front ? 1550 : 2048} height={front ? 2048 : 1550} />
      <Box bounds={sample.cameraBox} />
      {fusion && <Box projected bounds={sample.projectedBox} />}
    </svg>
  )
}

// A round cap on each zero-length segment renders the scan in two SVG paths.
function dots(points) {
  return points.map(([x, y]) => 'M' + x + ' ' + y + 'h0').join('')
}

function Cloud({ sample: { points, context, corners } }) {
  return (
    <svg viewBox="0 0 600 300" role="img" aria-label={'3D 검출 박스 안의 점 ' + points.length + '개와 주변 점 표본'}>
      <g fill="none" strokeLinecap="round">
        <path d={dots(context)} stroke="#8cabc9" strokeWidth="3.4" />
        <path d={dots(points)} stroke="#ffe4a0" strokeWidth="5" />
        <g stroke="#ffae30" strokeWidth="2.8">
          <polygon points={corners.slice(0, 4).join(' ')} />
          <polygon points={corners.slice(4).join(' ')} />
          {corners.slice(0, 4).map(([x, y], i) => (
            <line key={i} x1={x} y1={y} x2={corners[i + 4][0]} y2={corners[i + 4][1]} />
          ))}
        </g>
      </g>
    </svg>
  )
}

function Road() {
  return (
    <div className="mp-road">
      <div className="mp-node">
        <h3>도로 인식 <span>YOLOP</span></h3>
        <svg viewBox="300 851 960 480" role="img" aria-label="전방 영상에서 추출한 노면 표시 후보 두 곳의 윤곽">
          <image href="/content/images/utilities/mobius/front.jpg" width="1550" height="2048" />
          {markings.map((outline, i) => (
            <polygon key={i} points={outline.join(' ')} fill="#24efbb" fillOpacity=".48"
              stroke="#1bffca" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <p>전방 영상 · 노면 표시 후보 2곳</p>
      </div>
      <div className="mp-road-detail">
        <h3>노면 위치</h3>
        <p>왼쪽 윤곽 안에 LiDAR 점 110개, 오른쪽에 58개가 들어왔습니다. 이 점들의 좌표로 도로 위 위치를 잡습니다.</p>
      </div>
    </div>
  )
}

export default function MobiusPipeline() {
  const [sample, select] = useState(examples[0])
  const { run, decision, check } = cases[sample.id]
  return (
    <figure className="mp">
      <div className="mp-toolbar">
        <div role="group" aria-label="추론 사례">
          {examples.map(item => (
            <button type="button" key={item.id} aria-pressed={sample === item}
              onClick={() => select(item)}>{cases[item.id].name}</button>
          ))}
        </div>
        <span>Argoverse 2 · 14.40초 · {run.mode}</span>
      </div>
      <div className="mp-flow">
        <div className="mp-input">LiDAR 99,643점 · 직전 75ms 이내 카메라 영상 4장</div>
        <div className="mp-node mp-camera">
          <h3>카메라 <span>YOLOX-s</span></h3>
          <Camera sample={sample} />
          <p>{sample.id === 23 ? '전방 차량' : '좌전방 보행자'} · 점수 {sample.cameraScore.toFixed(3)}</p>
        </div>
        <div className="mp-node mp-cloud">
          <h3>LiDAR <span>{run.model}</span></h3>
          <Cloud sample={sample} />
          <p>박스 안 {sample.points.length}점 · 점수 {sample.score.toFixed(3)}</p>
        </div>
        <div className="mp-fusion" aria-live="polite" aria-atomic="true">
          <Camera sample={sample} fusion />
          <div>
            <h3>{sample.match ? '카메라 + LiDAR' : 'LiDAR 단독'} <span>IoU {(sample.iou * 100).toFixed(1)}%</span></h3>
            <div className="mp-key"><span>카메라</span><span>LiDAR 투영</span></div>
            <p>{decision(`${sample.range.toFixed(1)}m`)}</p>
          </div>
          <p className="mp-note">{check}</p>
        </div>
        <Road />
      </div>
      <figcaption>
        <details>
          <summary>판정 기준과 처리 시간</summary>
          <p>점선은 LiDAR 박스의 꼭짓점 8개를 사진에 옮겨 그 점들을 감싼 사각형입니다. 점선과 실선이 겹친 넓이를 두 사각형이 차지하는 전체 넓이로 나눈 값이 IoU입니다.</p>
          <p>Standard 설정에서는 같은 종류끼리 IoU 30% 이상일 때 연결합니다. 카메라 점수는 0.50 이상이어야 합니다. LiDAR 점수가 0.15 이상 0.35 미만이면 카메라 검출과 짝을 이뤄야 남습니다.</p>
          <p>이 프레임 한 장을 처리하는 데 {run.duration}초 걸렸습니다. 카메라 {run.cameraMs.toLocaleString('ko-KR')}ms(OpenVINO GPU)와 LiDAR {run.lidarMs.toLocaleString('ko-KR')}ms(CPU)는 병렬로 실행한 시간입니다.</p>
          <p>그림은 Möbius에서 실행한 결과로 그렸습니다. 박스 밖의 점은 일부만 표시했습니다. 공식 라벨은 추론이 끝난 뒤 검수에만 썼습니다.</p>
        </details>
        <small><a href="https://www.argoverse.org/av2.html">Argoverse 2 Sensor · Wilson 외</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a></small>
      </figcaption>
    </figure>
  )
}
