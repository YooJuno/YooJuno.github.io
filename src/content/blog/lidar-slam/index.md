---
title: "LiDAR SLAM"
slug: "lidar-slam"
date: "2026-12-31"
createdAt: "2026-12-31T16:48:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - SLAM
  - Cartographer
  - SLAM Toolbox
  - Mapping
summary: "스캔 정합과 Local Map 갱신, 재방문 검증과 Pose Graph Optimization. Hesai XT32 기록에서 확인한 잘못된 Loop Closure."
---

**LiDAR SLAM**은 연속된 LiDAR 스캔으로 센서의 위치를 추정하면서 주변 지도를 갱신한다. 같은 장소를 다시 관측하면 떨어져 있던 두 시점의 위치 관계를 이용해 누적 오차를 줄일 수 있다.

<dl class="algorithm-io">
<dt>분류</dt><dd>동시 위치 추정과 지도 작성</dd>
<dt>입력</dt><dd>시각이 기록된 2D 레이저 스캔 또는 3D 포인트 클라우드. 구성에 따라 IMU와 휠 오도메트리 추가</dd>
<dt>출력</dt><dd>지도 좌표계의 센서 궤적과 2D 점유 격자 또는 3D 지도</dd>
</dl>

<div id="오도메트리" class="post-heading-anchor" aria-hidden="true"></div>

## Odometry

첫 스캔의 좌표계를 원점으로 잡는다. 현재 포인트 클라우드를 직전 스캔에 맞추는 변환이 `ΔTₖ`이면 시작점 기준 자세는 `Tₖ = Tₖ₋₁ ΔTₖ`다. 2D에서는 X, Y, Yaw를, 3D에서는 X, Y, Z, Roll, Pitch, Yaw를 추정한다.

<div id="정합과-운동-추정" class="post-heading-anchor" aria-hidden="true"></div>

<div class="post-compact-table">

| 분류 | 대표 구현 | 추정에 쓰는 정보 |
| --- | --- | --- |
| Scan Matching | [KISS-ICP](/blog/kiss-icp/) | 현재 스캔과 Local Map의 대응점 |
| Feature-based | [LOAM](/blog/loam/) | 모서리와 평면까지의 거리 |
| [LiDAR–Inertial](/blog/lio/) | [FAST-LIO2](/blog/fast-lio2/) | IMU 예측과 LiDAR의 Point-to-Plane 잔차 |
| [Learning-based](/blog/deep-lidar-odometry/) | [DeLORA](/blog/deep-lidar-odometry/#delora) | 두 스캔을 투영한 거리 영상 |

</div>

[ICP](/blog/icp/), [GICP](/blog/gicp/), [NDT](/blog/ndt/)는 상대 변환을 계산하는 정합 알고리즘이다. KISS-ICP는 Point-to-Point ICP에 운동 예측, 대응 거리 조절, Local Map 관리를 더해 연속된 스캔의 자세를 추정한다.

<div id="로컬-맵" class="post-heading-anchor" aria-hidden="true"></div>

## Mapping

KISS-ICP는 첫 스캔으로 Local Map을 만든다. 다음 스캔을 지도에 정합하고, 구한 자세로 포인트를 옮겨 지도에 추가한다. 순서를 바꿔 먼저 추가하면 현재 스캔이 자기 자신과 대응할 수 있다. Voxel 안의 포인트 수를 제한하고 센서에서 멀어진 영역을 지운다.

<figure class="post-figure post-figure--diagram">

![FAST-LIO2가 복원한 건물 주변의 포인트 클라우드와 센서 이동 경로](./fast-lio2-mapping.jpg)

<figcaption>FAST-LIO2로 약 650 m의 실내외 구간을 지나며 각 스캔을 같은 좌표계에 누적한 결과다. 오른쪽 아래 확대도에는 계단의 단차와 센서 궤적이 함께 보인다. <a href="https://arxiv.org/pdf/2107.06829#page=15">Xu 외, 그림 7 일부</a></figcaption>
</figure>

전역 지도를 보정하려면 과거 관측과 그때의 자세도 필요하다. 시스템마다 이 둘을 보관하는 단위가 다르다.

<div id="lego-loam" class="post-heading-anchor" aria-hidden="true"></div>
<div id="slam-toolbox" class="post-heading-anchor" aria-hidden="true"></div>
<div id="cartographer" class="post-heading-anchor" aria-hidden="true"></div>

- **Keyframe Map** — [LeGO-LOAM](/blog/lego-loam/)은 keyframe에 모서리와 평면 특징을 저장한다. 주변 keyframe을 현재 지도 좌표계로 옮겨 정합에 쓴다.
- **Occupancy Grid** — [SLAM Toolbox](/blog/slam-toolbox/)는 2D scan과 자세를 그래프에 보관한다. 보정된 자세로 scan을 다시 배치해 점유 격자를 갱신한다.
- **Submap** — [Cartographer](/blog/cartographer/)는 여러 scan을 겹치는 작은 지도로 묶는다. 완성된 Submap의 내부 격자는 그대로 두고 지도 안의 위치와 방향을 조정한다.

<div id="루프-클로저" class="post-heading-anchor" aria-hidden="true"></div>

## Loop Closure

[Loop Closure](/blog/loop-closure/)에서는 과거 관측을 찾고, 현재 스캔과의 상대 자세를 검증한다. 장소 검색에는 Scan Context나 LiDAR Iris를, 정합에는 ICP나 NDT를 쓸 수 있다. Cartographer는 과거 Submap에서 Fast Correlative Scan Matching으로 후보를 찾고 Ceres Scan Matching으로 자세를 다듬는다.

### XT32 재방문 정합

![같은 통로를 여러 번 주행한 Hesai XT32 지도. 빨간색 키프레임들이 부채꼴로 벌어져 있다.](./xt32-full-map.png)

*Hesai XT32 · 약 28분, 스캔 16,638개, 키프레임 2,191개. 같은 통로를 여러 번 지났지만 지도에는 길이 여러 갈래로 그려졌다. [DDDMR 주행 기록](/blog/dddmr-navigation/#xt32-지도-왜곡)*

이 기록의 141초 부근에 서로 다른 통로가 연결됐다. 과거와 현재 포인트 클라우드를 이미 같은 지도 좌표계에 놓고, 두 키프레임의 위치 차이를 ICP 초기값으로 한 번 더 적용한 구간이다.

![동일한 포인트 클라우드에서 초기 변환만 바꾸어 비교한 XT32 재방문 정합. 중앙은 기존 초기값, 오른쪽은 단위 변환이다.](./xt32-first-loop.png)

*왼쪽은 정합 전, 가운데는 기존 초기값, 오른쪽은 단위 변환으로 시작한 결과다. 회색은 과거 관측, 주황색은 현재 관측이다.*

- 기존 초기값 — **20.136 m** 보정, 정합 점수 0.275, 채택
- 단위 변환 — **0.369 m** 보정, 정합 점수 0.795, 기각

이 구현의 채택 기준은 0.5였다. 초기값이 잘못된 쪽이 오히려 더 낮은 점수를 받았다. 비슷한 통로가 반복되면 정합 점수에 더해 변환 방향과 보정량을 확인해야 한다. [XT32 실험 조건](/blog/dddmr-navigation/#icp-초기값-비교)

## Optimization

[Pose Graph](/blog/slam-optimization/#pose-graph)에서 키프레임마다 LiDAR의 위치와 방향을 노드로 둔다. 연속 스캔의 Odometry와 재방문 때 얻은 상대 자세가 노드 사이의 제약이다.

[Pose Graph Optimization](/blog/slam-optimization/#pose-graph-optimization)으로 여러 키프레임의 자세가 바뀌면 각 스캔을 새 위치와 방향에 맞춰 다시 배치한다. 위 XT32 사례처럼 서로 다른 통로를 연결하면 같은 통로의 벽이 지도에서 여러 갈래로 벌어질 수 있다.

- **Cartographer** — Ceres Solver로 scan node와 Submap의 자세를 함께 최적화한다.
- **[LIO-SAM](/blog/lio-sam/)** — LiDAR와 IMU 등의 관측을 factor로 표현하고 iSAM2로 새 관측의 영향을 받은 부분을 갱신한다. Loop Closure가 없어도 실행된다.

### 지도 기반 주행

- **위치 추정** — [AMCL](/blog/nav2-navigation-study/#23-amcl)은 기존 2D 지도 위의 여러 위치 가설을 레이저 관측과 비교한다. SLAM Toolbox의 위치 추정 모드도 사용할 수 있다. `map → odom`은 한 곳에서만 발행한다.
- **경로 계획** — [Nav2](/blog/nav2-navigation-study/)는 저장된 지도와 새로운 장애물 관측을 비용지도에 반영해 목표까지의 경로를 구한다.
- **경로 추종** — [RPP·DWB·MPPI](/blog/nav2-controllers/)는 현재 위치와 경로, 로컬 비용지도를 이용해 속도 명령을 계산한다.

[Visual SLAM의 네 단계](/blog/visual-slam/)
