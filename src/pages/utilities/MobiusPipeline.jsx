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
    decision: distance => `두 센서 모두 좌전방 ${distance}에 있는 보행자를 검출했습니다.`,
    check: '카메라 박스와 영상에 투영한 LiDAR 박스의 겹침 비율(IoU)이 기준값 30%를 넘어 같은 사람으로 연결했습니다.',
  },
  26: {
    name: '보행자 #26', run: runs.single,
    decision: distance => `LiDAR가 ${distance} 거리에서 검출한 #26은 카메라 박스와 겹치는 비율이 30% 미만이라 연결되지 않았습니다.`,
    check: 'LiDAR 점수가 0.539로 단독 검출 기준인 0.35를 넘어 최종 결과에 남았습니다.',
  },
  23: {
    name: '차량 #23', run: runs.sequence,
    decision: distance => `전방 ${distance}에 있는 픽업트럭입니다. LiDAR 점수는 0.288로 단독 검출 기준인 0.35에 못 미칩니다.`,
    check: '카메라에서도 같은 차량을 검출해 박스를 유지했습니다. 이전 프레임의 관측과 연결해 위치를 갱신했습니다.',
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
        <h3>노면 표시의 위치 추정</h3>
        <p>전방 영상에서 찾은 두 영역에 LiDAR 점을 투영합니다. 왼쪽에 포함된 점 110개와 오른쪽의 58개로 각 영역의 실제 위치를 추정합니다.</p>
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
          <summary>센서 융합 기준과 처리 시간</summary>
          <p>실선은 카메라가 검출한 2D 박스입니다. 점선은 3D 박스의 꼭짓점 8개를 영상에 투영한 뒤 모두 포함하도록 그린 사각형입니다. 두 사각형의 교집합 면적을 합집합 면적으로 나눈 값이 IoU입니다.</p>
          <p>Standard 설정에서는 카메라 점수가 0.50 이상인 박스만 사용합니다. 객체 종류가 같고 IoU가 30% 이상이면 카메라별로 일대일 연결합니다. LiDAR 점수가 0.15 이상 0.35 미만인 박스는 카메라와 연결됐을 때만 유지합니다.</p>
          <p>이 프레임의 전체 처리 시간은 {run.duration}초입니다. 카메라 추론(OpenVINO GPU, {run.cameraMs.toLocaleString('ko-KR')}ms)과 LiDAR 추론(CPU, {run.lidarMs.toLocaleString('ko-KR')}ms)은 병렬로 실행했습니다.</p>
          <p>그림은 Möbius에서 실행한 결과를 시각화한 것입니다. 박스 바깥의 점은 일부만 표시했습니다. 공식 라벨은 검출이 끝난 뒤 평가에만 사용했습니다.</p>
        </details>
        <small><a href="https://www.argoverse.org/av2.html">Argoverse 2 Sensor · Wilson 외</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a></small>
      </figcaption>
    </figure>
  )
}
