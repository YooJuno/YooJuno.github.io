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

매장 진열대가 옮겨지거나 통로가 바뀌면 과거 지도의 일부를 새 관측으로 수정해야 한다. **SLAM Toolbox**는 2D 레이저 스캔과 포즈 그래프를 함께 보관해 여러 차례의 주행을 한 지도에 반영하는 [LiDAR SLAM](/blog/lidar-slam/) 패키지다.

<dl class="algorithm-io">
<dt>분류</dt><dd>포즈 그래프 기반 2D LiDAR SLAM</dd>
<dt>입력</dt><dd>LaserScan, 측정 시각의 오도메트리 자세, 센서 장착 변환</dd>
<dt>출력</dt><dd>위치와 방향(X, Y, 요), 점유 격자, map → odom 변환</dd>
</dl>

## 다중 세션 매핑

논문 그림 3의 사무실 지도는 두 차례에 걸쳐 작성됐다. 첫 주행에서 건물 일부를 매핑하고, 저장한 그래프를 다음 주행에서 불러왔다. 두 기록이 겹치는 곳에 루프 제약을 추가해 지도를 연결한 뒤 위치 추정 모드로 자율주행했다. [논문 그림 3][paper]

- **동기 매핑** — 처리 대기 중인 스캔을 버퍼에 보관한다. 지도 품질이 중요하거나 저장한 기록을 다시 처리할 때 사용한다.
- **비동기 매핑** — 이전 스캔 처리가 끝난 뒤 갱신 조건을 만족하는 새 관측을 처리한다. 루프 검증이 길어지면 일부 스캔을 건너뛸 수 있다.
- **위치 추정** — 최근 관측을 기존 그래프에 임시로 연결한다. 버퍼에서 빠진 관측과 제약은 제거하므로 현재 주행에서 생긴 변화가 지도에 영구 저장되지 않는다.

저자들이 보고한 실시간 매핑 사례의 규모는 최대 **약 24,000 m²**다. 논문은 해당 면적에서의 절대 위치 오차나 동일 조건에서 다른 방법과 비교한 궤적 오차를 제시하지 않았다.

아래의 탐색 조건과 수치는 [ROS 2 Jazzy의 비동기 매핑 설정][config]을 기준으로 했다.

## 스캔 정합

1. **초기 자세** — `/scan`의 측정 시각에 맞춰 `odom`에서 본 로봇 자세와 로봇 기준 LiDAR 장착 위치를 구한다.
2. **상관 격자** — 최근 스캔의 레이저 끝점을 격자에 표시한다. 주변 셀에도 거리에 따라 낮은 점수를 부여한다.
3. **자세 탐색** — 초기 자세 주변에서 X·Y·요를 바꿔 가며 현재 스캔의 끝점이 겹치는 셀의 점수를 합산하고 정규화한다. 가장 높은 점수를 얻은 자세 주변을 더 촘촘히 탐색한다.

[OpenKarto의 2단계 탐색][match]에서 쓰는 격자와 주행용 점유 격자는 해상도가 다를 수 있다. [ROS 2 Jazzy 비동기 설정][config]의 스캔 정합 격자는 **1 cm**, `/map`의 한 셀은 **5 cm**다. [정합 점수 계산][score]

## 재방문 검증

같은 복도를 왕복했다면 돌아올 때의 스캔을 처음 통과한 구간과 비교한다. 그래프에서 이미 가까이 연결된 최근 스캔은 [재방문 후보][candidate]에서 제외한다.

- **후보 검색** — 추정 위치 주변에서 연속된 과거 스캔을 찾는다. 위 설정의 검색 반경은 3 m, 최소 스캔 수는 10개다.
- **거친 정합** — 넓은 범위에서 위치와 방향을 탐색한다. 정합 점수가 0.35를 넘고 X·Y의 추정 분산이 각각 설정 상한보다 작아야 통과한다.
- **정밀 정합** — 좁은 범위에서 다시 정합해 점수가 0.45 이상이면 두 구간의 상대 자세를 그래프에 추가한다. [루프 채택 조건][verify]
- **자세 보정** — [Ceres][ceres]로 인접 스캔과 재방문 스캔의 제약을 함께 만족하도록 노드의 X·Y·요를 조정한다. [포즈 그래프 최적화](/blog/loop-closure/#포즈-그래프-최적화)

추정 위치가 실제 위치에서 크게 벗어나면 같은 복도를 지나도 과거 스캔이 검색 반경 밖에 남는다. 이 경우 정합 점수 기준을 낮춰도 후보가 생기지 않는다.

## 지도와 좌표계

보정한 자세로 스캔을 다시 배치하면 벽의 위치도 달라진다.

**별도 실험** — [통로 주행 기록](/blog/field-lidar-map-refinement/#재방문-통로-중복)에서는 같은 스캔 3,087개를 유지한 채 벽 방향을 보정하고 재방문 제약 13개를 직접 추가했다. 두 구간의 양방향 최근접 거리 중앙값은 11.407 m에서 0.0437 m로 줄었다.

로봇 기준 좌표계를 B, 지도 좌표계를 M, 오도메트리 좌표계를 O라 두면 같은 측정 시각의 [좌표 변환][tf]은 다음과 같다. `T_MB`는 B의 점을 M으로 옮기는 변환이다.

**`T_MO = T_MB · T_OB⁻¹`**

- `odom → base_link` — 오도메트리에서 제공하는 연속적인 움직임.
- `map → odom` — SLAM에서 구한 전역 보정. 루프가 닫히면 값이 바뀔 수 있다.

## 지도 저장과 Nav2

[저장 서비스][save]는 다음 주행에 필요한 데이터에 따라 선택한다.

- **`save_map`** — 점유 격자 이미지와 YAML 저장. [Nav2의 AMCL](/blog/nav2-navigation-study/#23-amcl)에서 위치 추정에 사용.
- **`serialize_map`** — 포즈 그래프와 스캔 데이터 저장. `deserialize_map`으로 읽어 기존 지도에 이어서 매핑하거나 SLAM Toolbox의 위치 추정 모드에 사용.

[Nav2 좌표계 구성][nav2]에서는 SLAM Toolbox와 AMCL 중 한 곳에서만 `map → odom`을 발행한다.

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
