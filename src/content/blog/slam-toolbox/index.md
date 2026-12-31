---
title: "SLAM Toolbox"
slug: "slam-toolbox"
date: "2026-12-31"
createdAt: "2026-12-31T16:59:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - SLAM
  - SLAM Toolbox
  - ROS 2
  - Nav2
summary: "2D 레이저 스캔의 상관 정합과 재방문 제약. 포즈 그래프를 보정해 점유 격자와 map → odom 변환을 갱신하는 과정."
---

[Steve Macenski · Ivona Jambrecic, JOSS 2021][paper]

**SLAM Toolbox**는 2D LiDAR 스캔을 정합해 로봇의 위치와 방향(X, Y, yaw)을 추정하고 점유 격자 지도를 만드는 ROS 2 [SLAM](/blog/lidar-slam/) 패키지다.

<dl class="algorithm-io">
<dt>분류</dt><dd>포즈 그래프 기반 2D LiDAR SLAM</dd>
<dt>입력</dt><dd>LaserScan, 측정 시각의 오도메트리 자세, 센서 장착 변환</dd>
<dt>출력</dt><dd>로봇 자세, 점유 격자 지도, map → odom 변환</dd>
</dl>

## 스캔 정합

[ROS 2 Jazzy 비동기 매핑 설정][config]에서 한 스캔의 자세를 구하는 과정이다.

1. **초기 자세** — `/scan`의 측정 시각에 맞춰 `odom`에서 본 로봇 자세와 로봇 기준 LiDAR 장착 위치를 구한다.
2. **상관 격자** — 최근 스캔의 레이저 끝점을 격자에 표시한다. 주변 셀에도 거리에 따라 낮은 점수를 부여한다.
3. **자세 탐색** — 초기 자세 주변에서 X, Y, yaw를 바꿔 가며 현재 스캔의 끝점이 겹치는 셀의 점수를 합산하고 정규화한다. 가장 높은 점수를 얻은 자세 주변을 더 촘촘히 탐색한다.

[OpenKarto의 2단계 탐색][match]에서 쓰는 격자와 주행용 점유 격자는 해상도가 다를 수 있다. [ROS 2 Jazzy 비동기 설정][config]의 스캔 정합 격자는 **1 cm**, `/map`의 한 셀은 **5 cm**다. [정합 점수 계산][score]

## 재방문 검증

- **후보 검색** — 추정 위치에서 반경 3 m 이내에 있는 연속된 과거 스캔 10개 이상을 찾는다. 그래프에서 이미 가까이 연결된 스캔은 [후보에서 제외한다][candidate].
- **거친 정합** — 넓은 범위에서 위치와 방향을 탐색한다. 정합 점수가 0.35를 넘고 X·Y의 추정 분산이 각각 설정 상한보다 작아야 통과한다.
- **정밀 정합** — 좁은 범위에서 다시 정합해 점수가 0.45 이상이면 두 구간의 상대 자세를 그래프에 추가한다. [루프 채택 조건][verify]
- **자세 보정** — [Ceres][ceres]로 인접 스캔과 재방문 스캔의 제약을 함께 만족하도록 노드의 X, Y, yaw를 조정한다. [Pose Graph의 노드와 제약](/blog/slam-optimization/#pose-graph)

위치 오차가 커서 과거 스캔이 검색 반경을 벗어나면 정합 점수 기준을 낮춰도 해당 구간을 찾을 수 없다.

<figure class="post-figure post-figure--diagram">

![포즈 그래프 편집 화면. 파란 원으로 표시한 노드와 지도에 겹쳐 표시한 레이저 스캔.](./scan-node-edit.png)

<figcaption>노드 하나의 자세를 수동으로 조정하는 장면이다. 오른쪽 벽을 따라 색으로 표시한 스캔이 지도와 어긋나 있다. <a href="https://joss.theoj.org/papers/10.21105/joss.02783.pdf#page=4">Macenski·Jambrecic, 그림 2</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

## 지도와 좌표계

스캔 간 상대 자세를 제약으로 두고 포즈 그래프를 최적화한다. 각 스캔을 보정된 자세에 다시 배치해 점유 격자를 갱신하고 `map → odom` 변환을 계산한다.

로봇 기준 좌표계를 B, 지도 좌표계를 M, 오도메트리 좌표계를 O라 두면 같은 측정 시각의 [좌표 변환][tf]은 다음과 같다. `T_MB`는 B의 점을 M으로 옮기는 변환이다.

**`T_MO = T_MB · T_OB⁻¹`**

- `odom → base_link` — 오도메트리에서 제공하는 연속적인 움직임.
- `map → odom` — SLAM에서 구한 전역 보정. 루프가 닫히면 값이 바뀔 수 있다.

## 다중 세션 매핑

[원 논문][paper]에서는 첫 주행의 포즈 그래프와 스캔을 저장하고 두 번째 주행에서 다시 불러왔다. 두 경로가 겹치는 구간을 정합해 루프 제약을 추가하고 하나의 사무실 지도를 만들었다.

<figure class="post-figure post-figure--diagram">

![두 차례에 걸쳐 작성한 사무실 점유 격자. 왼쪽 아래 직사각형에는 Anti-Robot Zone이라고 표기돼 있다.](./office-sessions.png)

<figcaption>검은색은 벽과 장애물, 흰색은 빈 공간, 회색은 미관측 영역이다. 왼쪽 아래 사각형은 로봇 진입 금지 구역이다. <a href="https://joss.theoj.org/papers/10.21105/joss.02783.pdf#page=5">Macenski·Jambrecic, 그림 3</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
</figure>

- **동기 매핑** — 처리 대기 중인 스캔을 버퍼에 보관한다. 지도 품질이 중요하거나 저장한 기록을 다시 처리할 때 사용한다.
- **비동기 매핑** — 이전 스캔 처리가 끝난 뒤 갱신 조건을 만족하는 새 관측을 처리한다. 루프 검증이 길어지면 일부 스캔을 건너뛸 수 있다.
- **위치 추정** — 최근 관측을 기존 그래프에 임시로 연결한다. 버퍼에서 빠진 관측과 제약은 제거하므로 현재 주행에서 생긴 변화가 지도에 영구 저장되지 않는다.

저자들이 보고한 실시간 매핑 최대 면적은 약 **24,000 m²**다. 해당 규모의 궤적 오차는 논문에 제시되지 않았다.

## 지도 저장과 Nav2

[저장 서비스][save]는 다음 주행에 필요한 데이터에 따라 선택한다.

- **`save_map`** — 점유 격자 이미지와 YAML 저장. [Nav2의 AMCL](/blog/nav2-navigation-study/#23-amcl)에서 위치 추정에 사용.
- **`serialize_map`** — 포즈 그래프와 스캔 데이터 저장. `deserialize_map`으로 읽어 기존 지도에 이어서 매핑하거나 SLAM Toolbox의 위치 추정 모드에 사용.

[Nav2 좌표계 구성][nav2]에서는 SLAM Toolbox와 AMCL 중 한 곳에서만 `map → odom`을 발행한다.

관련 실험 — [재방문 제약에 따른 포인트 클라우드 정합 오차](/blog/field-lidar-map-refinement/#재방문-통로-중복)

[paper]: https://joss.theoj.org/papers/10.21105/joss.02783.pdf
[match]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/lib/karto_sdk/src/Mapper.cpp#L535-L635
[score]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/lib/karto_sdk/src/Mapper.cpp#L1172-L1208
[config]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/config/mapper_params_online_async.yaml
[candidate]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/lib/karto_sdk/src/Mapper.cpp#L1960-L2010
[verify]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/lib/karto_sdk/src/Mapper.cpp#L1500-L1557
[ceres]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/solvers/ceres_solver.cpp
[tf]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/src/slam_toolbox_common.cpp#L649-L730
[save]: https://github.com/SteveMacenski/slam_toolbox/blob/f84dad92a6579aeff4fe0c2590bbc74d3348e5af/README.md#L187-L196
[nav2]: https://docs.nav2.org/jazzy/getting_started/navigation_concepts/state_estimation/
