---
title: "ORB-SLAM"
slug: "slam-where-am-i"
date: "2024-08-30"
updated: "2026-12-31"
category: "Perception"
tags:
  - SLAM
  - ORB-SLAM
  - Localization
  - Mapping
  - Robotics
  - Computer Vision
summary: "단안 카메라의 ORB 특징점으로 자세를 추정하고 지도를 갱신하는 과정. Tracking, Local Mapping, Loop Closing."
---

[Mur-Artal · Montiel · Tardós, IEEE Transactions on Robotics, 2015](https://arxiv.org/abs/1502.00956) · [ORB-SLAM 공개 구현](https://github.com/raulmur/ORB_SLAM)

**ORB-SLAM**은 단안 영상의 Tracking, Local Mapping, Loop Closing에서 같은 ORB 특징을 사용한다. 단안 카메라에서 누적되는 축척 오차까지 추정해 경로를 보정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>Feature-based Visual SLAM · Monocular</dd>
<dt>입력</dt><dd>연속 단안 영상, 카메라 내부 파라미터와 왜곡 계수</dd>
<dt>출력</dt><dd>카메라 궤적, 키프레임, 3D 특징점 지도. 단안만으로는 절대 축척을 결정할 수 없다.</dd>
</dl>

## 단안 카메라의 Scale Drift

단안 [Visual SLAM](/blog/visual-slam/)에서는 영상만으로 실제 거리의 축척을 결정할 수 없다. 주행 중 추정 축척이 변하면 같은 구간을 다시 촬영했을 때 두 지도에서 대응하는 3D 점 사이의 거리 비율이 달라진다.

ORB-SLAM은 재방문 구간 사이의 상대 변환을 위치, 회전, 축척을 포함한 Sim(3)로 추정한다. 이 제약을 Essential Graph에 추가해 지도 전체의 축척 오차를 보정한다.

## SLAM Pipeline

![Tracking, Local Mapping, Loop Closing이 지도와 장소 검색 데이터베이스를 공유하는 ORB-SLAM 구성도](./image_6-1.png)

*원 논문 [그림 1](https://arxiv.org/pdf/1502.00956#page=4). Tracking은 매 프레임 실행한다. Local Mapping과 Loop Closing은 새 keyframe을 처리한다.*

### Initialization

첫 두 영상에서 대응하는 ORB 특징을 찾고 RANSAC으로 두 모델을 병렬 추정한다.

- **Homography H** — 관측점이 한 평면에 몰리거나 시차가 작을 때 유리하다.
- **Fundamental Matrix F** — 깊이가 다른 물체를 충분한 시차로 관측했을 때 두 영상의 기하 관계를 표현한다.

논문의 선택 기준은 `S_H / (S_H + S_F) > 0.45`다. 이 경우 H를 선택한다. 후보 자세마다 삼각측량해 두 카메라 앞에 놓이는 점, 시차, reprojection error를 확인한다. 여러 자세가 비슷하게 설명되면 초기화를 미룬다. [논문 IV절](https://arxiv.org/pdf/1502.00956#page=5)

### Tracking

1. 직전 운동으로 현재 자세를 예측한다. 지도에서 보일 만한 3D 점을 영상에 투영하고 주변에서 ORB descriptor를 비교한다.
2. 대응한 3D 점은 고정하고 카메라 자세만 움직여 reprojection error를 줄인다.
3. 추적이 끊기면 DBoW2로 과거 keyframe을 검색한다. PnP와 RANSAC으로 위치를 복구하고 주변 지도와 대응을 다시 찾는다.

### Local Mapping

새 keyframe과 같은 점을 많이 보는 이웃을 Covisibility Graph에서 찾는다. 이웃 영상 사이에서 새 점을 삼각측량하고 Local Bundle Adjustment로 주변 카메라 자세와 점 위치를 함께 다듬는다.

새로운 시점을 놓치지 않도록 keyframe을 자주 추가한 뒤 중복을 제거한다. 한 keyframe의 지도점 중 90%를 다른 keyframe 세 개 이상에서 같은 해상도 이상으로 관측했다면 제거 대상으로 본다. [논문 VI절](https://arxiv.org/pdf/1502.00956#page=8)

<figure class="post-figure post-figure--diagram">

![ORB-SLAM의 KeyFrame과 MapPoint, Covisibility Graph, Spanning Tree, Essential Graph 비교](./graphs.png)

<figcaption>(b)는 같은 3D 점을 관측한 keyframe의 연결이다. (d)는 (c)의 spanning tree와 루프에 강한 연결만 더해 최적화할 edge 수를 줄였다. <a href="https://arxiv.org/pdf/1502.00956#page=5">Mur-Artal 외, 2015, 그림 2</a></figcaption>
</figure>

### Loop Closing

- **검색** — 직접 연결된 이웃을 제외하고 DBoW2로 과거 keyframe을 찾는다. 세 번 연속으로 일관된 후보군을 검출해야 다음 단계로 넘어간다.
- **검증** — 양쪽의 3D 대응점으로 RANSAC을 수행해 `p′ = sRp + t`를 구한다. Sim(3)은 회전 3개, 이동 3개와 축척 `s`를 포함한다.
- **보정** — 양쪽 지도의 중복 점을 합친다. Spanning Tree, 강한 Covisibility 연결, Loop Edge를 남긴 Essential Graph에서 자세와 축척을 보정한다.

[Loop Closure](/blog/loop-closure/#visual-place-recognition) · [논문 VII절](https://arxiv.org/pdf/1502.00956#page=8)

<figure class="post-figure post-figure--diagram">

![New College 시퀀스에서 루프 제약을 적용하기 전후의 지도](./new-college.png)

<figcaption>위쪽의 파란 선은 재방문으로 연결된 두 구간 사이의 간격이다. 아래쪽에서는 지도를 보정한 뒤 두 구간이 하나의 경로로 이어진다. <a href="https://arxiv.org/pdf/1502.00956#page=10">Mur-Artal 외, 2015, 그림 5</a></figcaption>
</figure>

## KITTI 09

원 논문은 주행 끝에서 루프가 닫히는 **KITTI 09**의 동일한 실행 결과에 여러 보정법을 적용했다. [표 VI](https://arxiv.org/pdf/1502.00956#page=15)에서 보고한 값은 keyframe 궤적의 RMSE와 최적화에 걸린 시간이다.

<div class="post-compact-table">

| Loop 보정 | RMSE | 소요 시간 |
| --- | ---: | ---: |
| 보정 전 | 48.77 m | — |
| Full BA 100회 | 18.82 m | 72.16 s |
| Essential Graph | 8.36 m | 0.48 s |
| Essential Graph 후 BA 20회 | 7.22 m | 13.40 s |

</div>

Essential Graph는 연결 기준 `θmin = 100`으로 edge 1,979개를 남기고 10회 반복했다. 보정 전 오차가 큰 이 구간에서는 Full BA부터 실행했을 때 수렴이 느렸다. 그래프로 먼저 궤적을 맞춘 뒤 BA를 추가하면 1.14 m 더 줄었지만 최적화 시간은 12.92초 늘었다.

이 수치는 한 번의 Loop 보정 비용이다. 매 프레임의 Tracking 속도는 별도로 측정해야 한다. 단안에서 상대적인 축척 오차를 고쳐도 실제 1 m에 대응하는 지도 단위는 외부 기준이 있어야 정해진다.

<figure class="post-figure">

![KITTI 일곱 개 시퀀스의 ORB-SLAM 추정 궤적과 기준 궤적 비교](./kitti-tracks.png)

<figcaption>파란색은 단안 ORB-SLAM의 추정 궤적, 빨간색은 기준 궤적이다. 표에서 비교한 시퀀스 09는 아래쪽 세 번째 패널이다. <a href="https://arxiv.org/pdf/1502.00956#page=14">Mur-Artal 외, 2015, 그림 12</a></figcaption>
</figure>

[SLAM Optimization](/blog/slam-optimization/) · [stella_vslam](/blog/stella-vslam/) · [Structure from Motion](/blog/structure-from-motion/)
