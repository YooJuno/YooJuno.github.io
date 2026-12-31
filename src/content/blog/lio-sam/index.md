---
title: "LIO-SAM"
slug: "lio-sam"
date: "2026-12-31"
createdAt: "2026-12-31T16:54:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - IMU
  - LIO
  - SLAM
  - Mapping
summary: "IMU 사전적분과 LiDAR 키프레임 정합. MIT Campus에서 GPS와 루프 클로저 제약에 따른 출발점 복귀 오차."
---

**LIO-SAM**은 IMU로 계산한 움직임과 LiDAR로 측정한 상대 자세를 팩터 그래프에 넣어 궤적과 지도를 함께 보정한다. [Shan 외, IROS 2020](https://arxiv.org/abs/2007.00258)

<dl class="algorithm-io">
<dt>분류</dt><dd>팩터 그래프 기반 LiDAR·IMU SLAM</dd>
<dt>입력</dt><dd>채널 번호와 포인트별 시각이 있는 3D 스캔, IMU 측정값, 센서 간 보정값, 선택적으로 GPS 위치</dd>
<dt>출력</dt><dd>IMU 주기의 오도메트리, 보정된 키프레임 궤적과 3D 지도</dd>
</dl>

긴 구간을 주행하면 최근 스캔끼리는 잘 맞아도 출발지에 돌아왔을 때 같은 벽이 두 곳에 그려질 수 있다. LIO-SAM은 매 스캔의 정합 범위를 주변 키프레임으로 제한하고, 먼 시점 사이의 오차는 별도의 그래프에서 보정한다.

## IMU 사전적분

두 LiDAR 관측 사이에는 여러 개의 IMU 샘플이 들어온다. 매번 모든 샘플을 그래프에 추가하면 최적화할 상태 수가 빠르게 늘어난다.

- **적분 구간** — 연속한 두 보정 시점 사이의 각속도와 비력을 누적한다.
- **사전적분 결과** — 시작 자세를 기준으로 한 회전·속도·위치 변화량과 불확실성.
- **제약** — 두 시점의 추정 상태에서 계산한 변화량과 사전적분 결과를 비교한다. LiDAR로 자세가 보정되면 IMU 바이어스 추정에도 반영한다.

[Shan 외, LIO-SAM III-B](https://arxiv.org/html/2007.00258#S3.SS2)

<figure class="post-figure post-figure--diagram">

![현장 사진과 같은 회전 구간에서 LOAM과 LIO-SAM이 복원한 건물 입구](./rotation.jpg)

<figcaption>제자리에서 센서를 최대 133.7°/s로 회전한 실험이다. 가운데 LOAM 지도에서 흐릿하게 겹친 유리문과 기둥이 아래 LIO-SAM 지도에서는 분리된다. <a href="https://arxiv.org/pdf/2007.00258#page=5">Shan 외, 그림 3</a></figcaption>
</figure>

## LiDAR 키프레임

1. IMU로 스캔 중의 회전을 보정하고 정합의 초기 자세를 예측한다.
2. [LOAM](/blog/loam/)의 모서리·평면 특징을 추출한다. 주변 키프레임의 특징을 지도 좌표계로 옮겨 로컬 맵을 구성한다.
3. 현재 특징점과 로컬 맵의 직선·평면 사이 거리를 줄인다.
4. 이동량이나 회전량이 기준을 넘으면 키프레임을 저장하고 이전 키프레임과의 상대 자세를 그래프에 추가한다.

<figure class="post-figure">

![연속한 상태를 잇는 IMU·LiDAR 제약과 GPS 위치 제약, 멀리 떨어진 두 시점 사이의 루프 제약](./lio-sam-factors.png)

<figcaption>주황색은 IMU 사전적분, 초록색은 LiDAR 정합 제약이다. 검은 곡선은 재방문으로 연결된 두 시점을 잇는다. <a href="https://arxiv.org/pdf/2007.00258#page=2">Shan 외, 그림 1</a> 인용.</figcaption>
</figure>

## 두 개의 그래프

[공개 ROS 1 구현](https://github.com/TixiaoShan/LIO-SAM#system-architecture)은 상태를 갱신하는 주기와 보관 범위에 따라 그래프를 나눈다.

- **IMU 그래프** — LiDAR 정합 결과로 자세·속도·바이어스를 보정한다. 최신 상태와 불확실성을 넘겨받아 주기적으로 그래프를 초기화한다. [imuPreintegration.cpp](https://github.com/TixiaoShan/LIO-SAM/blob/master/src/imuPreintegration.cpp)
- **지도 그래프** — 키프레임의 자세를 계속 보관한다. GPS가 유효하면 위치 제약을, 재방문을 확인하면 과거 키프레임과의 상대 자세 제약을 추가한다. [mapOptmization.cpp](https://github.com/TixiaoShan/LIO-SAM/blob/master/src/mapOptmization.cpp)

[루프 클로저](/blog/loop-closure/)를 켜면 추정 위치 주변에서 시간 차가 충분한 과거 키프레임을 찾는다. 현재 특징점을 과거 후보 주변의 지도에 ICP로 맞추고, 검증한 변환을 그래프에 추가한 뒤 iSAM2로 자세를 갱신한다.

## MIT Campus

원 논문의 Campus 실험에서는 Velodyne VLP-16, MicroStrain 3DM-GX5-25 IMU, Reach M GPS를 손에 들고 1,437 m를 걸어 출발점으로 돌아왔다. 건물과 나무에 가려진 구간에서는 GPS 관측을 얻기 어려웠다.

<div class="post-compact-table">

| 구성 | 출발점 복귀 오차 |
| --- | ---: |
| IMU 사전적분 + LiDAR 정합 | 9.44 m |
| GPS 추가 | 6.87 m |
| GPS와 루프 클로저 추가 | 0.12 m |

</div>

<figure class="post-figure post-figure--diagram">

![MIT Campus 보행 궤적 네 가지와 출발점 부근의 종점 확대도](./lio-sam-campus.png)

<figcaption>가운데 확대도에서 검은 선(LIO-GPS)은 출발점인 빨간 점 왼쪽에서 끝난다. 청록색 선(LIO-SAM)의 끝은 빨간 점과 거의 겹친다. <a href="https://arxiv.org/pdf/2007.00258#page=7">Shan 외, 그림 5(a)</a> 인용.</figcaption>
</figure>

GPS가 끊긴 후반부에 누적된 오차는 출발점 부근의 재방문 제약으로 줄었다. 0.12 m는 시작 위치와 종료 위치의 추정값 사이 거리다. 경로 중간의 위치 오차는 이 값만으로 알 수 없다.

[Campus 실험과 표 II](https://arxiv.org/html/2007.00258#S4.SS3) · [원본 구현의 IMU·LiDAR 입력 조건](https://github.com/TixiaoShan/LIO-SAM#prepare-lidar-data) · [LIO 방식 비교](/blog/lio/#추정-방식)
