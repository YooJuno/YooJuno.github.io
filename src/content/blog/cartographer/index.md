---
title: "Cartographer"
slug: "cartographer"
date: "2026-12-31"
createdAt: "2026-12-31T17:00:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - SLAM
  - Cartographer
  - Mapping
summary: "스캔을 공유하는 서브맵의 생성과 종료 조건. 과거 서브맵에서 재방문 위치를 찾고 전체 궤적과 지도를 보정하는 과정."
---

[Wolfgang Hess · Damon Kohler · Holger Rapp · Daniel Andor, ICRA 2016][paper]

**Cartographer**는 스캔을 짧은 구간별로 정합해 서브맵을 만들고, 스캔과 서브맵의 상대 자세를 이용해 전체 궤적을 보정하는 [LiDAR SLAM](/blog/lidar-slam/) 시스템이다. 원 논문은 2D 서브맵에서 루프 제약을 찾는 탐색 비용을 줄였다.

<dl class="algorithm-io">
<dt>분류</dt><dd>서브맵 기반 2D·3D LiDAR SLAM</dd>
<dt>입력</dt><dd>레이저 스캔 또는 포인트 클라우드, 3D 구성에서는 IMU 필수</dd>
<dt>출력</dt><dd>지도 좌표계의 궤적, 서브맵과 각 서브맵의 위치·회전</dd>
</dl>

## 로컬 정합

기본 2D 구성은 먼저 만든 활성 서브맵을 정합 기준으로 쓴다. 새 서브맵을 시작한 직후에도 직전 구간의 벽과 모서리를 이용할 수 있다.

1. **자세 예측** — 최근 자세와 사용 가능한 IMU·오도메트리 관측으로 현재 스캔의 초기 자세를 구한다.
2. **Ceres Scan Matcher** — 스캔 끝점이 서브맵에서 점유 확률이 높은 셀에 놓이도록 X, Y, yaw를 조정한다. 예측한 이동과 회전에서 멀어질 때의 비용도 함께 계산한다.
3. **Motion Filter** — 직전 삽입 시점에서 경과 시간, 이동 거리, 회전각이 모두 작으면 이번 관측은 지도에 추가하지 않는다.

[2D 정합 코드][local]에서 선택적으로 사용하는 **Real-Time Correlative Scan Matcher**는 Ceres를 실행하기 전에 초기 자세 주변을 격자로 탐색한다. [기본 설정][settings]에서는 꺼져 있다.

<figure class="post-figure post-figure--diagram">

![센서에서 뻗은 여섯 개의 광선과 점유 격자. 끝점이 있는 셀에는 ×가 표기돼 있다.](./cartographer-hits.png)

<figcaption>광선이 끝난 셀(×)은 점유 확률을 높이고, 광선이 통과한 회색 셀은 낮춘다. <a href="https://research.google.com/pubs/archive/45466.pdf#page=2">Hess 외, 그림 2</a> 인용.</figcaption>
</figure>

## 서브맵의 중첩 구간

[2D 서브맵 생성 코드][submap]에서 `num_range_data`를 N으로 두면, 가장 최근 서브맵에 관측이 N회 쌓인 다음 새로운 서브맵을 시작한다. 기존 서브맵은 2N회까지 계속 갱신한다.

**기본 설정 N = 90**

| 삽입 순서 | 관측을 추가하는 서브맵 |
| --- | --- |
| 1–90 | A |
| 91–180 | A와 B |
| 181–270 | B와 C |
| 271–360 | C와 D |

A와 B는 91번째부터 180번째까지 같은 관측 90개를 공유한다. 180번째 삽입을 마치면 A의 내부 격자는 고정된다. 표에서는 스캔 누적과 이동 필터를 거쳐 실제로 지도에 넣은 관측만 센다.

## 루프 클로저

[2D 루프 클로저 논문][paper]은 현재 스캔을 과거 서브맵의 어느 위치에 놓아야 가장 잘 겹치는지 탐색한다.

- **Fast Correlative Scan Matching** — 회전 후보별로 이동 범위를 나눈다. 거친 격자에서 계산한 점수 상한이 현재 최고 점수보다 낮은 영역은 더 세밀하게 검사할 필요가 없다. 이 탐색을 분기 한정법이라고 한다.
- **Ceres Scan Matching** — 점수 기준을 통과한 후보 주변에서 위치와 회전을 연속 좌표로 다시 추정한다. [제약 생성 코드][constraint]
- **포즈 그래프 최적화** — 스캔을 삽입할 때 얻은 상대 자세와 재방문 정합 결과를 함께 사용해 스캔 노드와 서브맵의 자세를 조정한다. [루프 클로저와 포즈 그래프](/blog/loop-closure/#cartographer)

<figure class="post-figure">

![같은 서브맵의 1, 4, 16, 64셀 크기 사전 계산 격자. 오른쪽 아래로 갈수록 벽의 폭이 넓어진다.](./cartographer-precomputed-grids.png)

<figcaption>왼쪽 위부터 한 변이 1·4·16·64셀인 영역의 최댓값을 저장했다. 점수 상한을 구하는 범위가 넓을수록 벽이 두껍게 보인다. <a href="https://research.google.com/pubs/archive/45466.pdf#page=5">Hess 외, 그림 3</a> 인용.</figcaption>
</figure>

보정으로 A가 회전하면 그 안의 벽과 기둥도 같은 각도로 회전한다. A를 만들 때 이미 벽이 휘었다면 서브맵 배치를 바꿔도 그 휨은 남는다.

## 원 논문의 루프 검출 결과

저자들은 공개 데이터 여섯 개에서 그래프에 추가한 루프 제약을 평가했다. 표의 정밀도는 **채택한 제약 가운데 전역 최적화 후에도 위치 잔차가 20 cm 이하이고 각도 잔차가 1° 이하인 비율**이다. [논문 VI-C, 표 IV][results]

<div class="post-compact-table">

| 주행 기록 | 채택한 제약 | 정밀도 |
| --- | ---: | ---: |
| Aces | 971 | 98.1% |
| Intel | 5,786 | 97.2% |
| MIT Killian Court | 916 | 93.4% |
| MIT CSAIL | 1,857 | 94.1% |
| Freiburg 건물 79 | 412 | 99.8% |
| Freiburg 병원 | 554 | 77.3% |

</div>

Freiburg 병원에서는 성긴 격자와 낮은 정합 점수 기준을 사용해 잘못된 연결이 늘었다. 점수 기준을 높이면 정밀도는 개선됐지만, 기준 궤적과 비교한 일부 오차는 오히려 커졌다.

데이터에 스캔과 서브맵 사이의 정답 쌍이 없어 최적화 후 잔차로 판정했다. 놓친 재방문 횟수나 3D 주행 성능은 이 표에서 알 수 없다.

<figure class="post-figure post-figure--diagram">

![Revo LDS의 2D 레이저 스캔으로 작성한 Cartographer의 실내 지도와 주행 궤적](./revo-lds.png)

<figcaption>Revo LDS로 만든 5 cm 해상도의 지도다. 주황색 선은 센서 궤적이고, 주변의 검은 선은 벽과 장애물의 윤곽이다. <a href="https://research.google.com/pubs/archive/45466.pdf#page=6">Hess 외, 그림 5</a></figcaption>
</figure>

## 2D와 3D

- **2D** — X, Y, yaw 추정. 기본 격자 해상도는 5 cm다. IMU를 쓰지 않는 구성도 가능하다.
- **3D** — X·Y·Z·롤·피치·요 추정. IMU로 중력 방향을 구하고, 해상도가 다른 두 3D 격자에 각각 포인트 클라우드를 정합한다. [Cartographer 알고리즘 문서][guide]

[Cartographer ROS의 점유 격자 노드][ros]는 서브맵과 각 서브맵의 전역 자세를 읽어 2D 지도를 만든다. [Nav2](/blog/nav2-navigation-study/#3-costmap과-충돌-영역)에서 이 지도를 정적 레이어로 쓰려면 지도 좌표계와 로봇의 위치 추정 좌표계를 일치시켜야 한다.

[local]: https://github.com/googlecartographer/cartographer/blob/877157a0d91788a7700221d87232d412cb3c1ef4/cartographer/mapping/internal/2d/local_trajectory_builder_2d.cc#L65-L94
[settings]: https://github.com/googlecartographer/cartographer/blob/877157a0d91788a7700221d87232d412cb3c1ef4/configuration_files/trajectory_builder_2d.lua
[submap]: https://github.com/googlecartographer/cartographer/blob/877157a0d91788a7700221d87232d412cb3c1ef4/cartographer/mapping/2d/submap_2d.cc#L161-L174
[paper]: https://research.google/pubs/real-time-loop-closure-in-2d-lidar-slam/
[constraint]: https://github.com/googlecartographer/cartographer/blob/877157a0d91788a7700221d87232d412cb3c1ef4/cartographer/mapping/internal/constraints/constraint_builder_2d.cc#L206-L266
[results]: https://research.google.com/pubs/archive/45466.pdf#page=7
[guide]: https://google-cartographer-ros.readthedocs.io/en/latest/algo_walkthrough.html
[ros]: https://google-cartographer-ros.readthedocs.io/en/latest/ros_api.html
