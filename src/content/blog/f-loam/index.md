---
title: "F-LOAM"
slug: "f-loam"
date: "2026-12-31"
createdAt: "2026-12-31T16:58:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - LOAM
  - F-LOAM
  - Odometry
  - Mapping
summary: "F-LOAM의 로컬 지도 정합과 두 단계 스캔 왜곡 보정. 직전 두 자세를 이용한 초기값 계산과 공개 코드의 대응점 갱신."
---

[Han Wang · Chen Wang · Chun-Lin Chen · Lihua Xie, IROS 2021][paper]

[LOAM](/blog/loam/)은 직전 스캔과 반복 정합하며 스캔 중 움직임을 추정한다. **F-LOAM**은 이 계산을 줄이기 위해 현재 특징점을 로컬 지도에 직접 맞춘다. 스캔 왜곡은 정합 전과 지도 반영 전에 한 번씩 보정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>특징 기반 3D LiDAR 오도메트리와 매핑</dd>
<dt>입력</dt><dd>회전식 LiDAR의 연속 포인트 클라우드, 채널별 수직각과 스캔 내 측정 순서</dd>
<dt>출력</dt><dd>센서의 위치(X, Y, Z)와 회전(롤, 피치, 요), 모서리·평면 특징 지도</dd>
</dl>

## 원 논문의 실험

### 창고 주행

<figure class="post-figure">

![왼쪽의 자율운반차와 가운데 창고 포인트 클라우드 지도. 점선은 지도 속 설비와 현장 사진을 연결한다.](./floam-agv.jpg)

<figcaption>VLP-16을 장착한 운반차가 창고를 주행하며 만든 지도다. 가운데 빨간 선은 운반차가 이동한 경로다. <a href="https://arxiv.org/pdf/2107.00822#page=6">Wang 외, 그림 5</a> 인용.</figcaption>
</figure>

저자들은 F-LOAM에서 스캔 왜곡 보정 방식만 바꿔 계산 시간과 위치 오차를 비교했다. [논문 IV-C, 표 I][paper]

<div class="post-compact-table">

| 왜곡 보정 | 프레임당 시간 | 위치 오차 |
| --- | ---: | ---: |
| 생략 | 66.33 ms | 2.132 cm |
| LOAM식 반복 보정 | 84.52 ms | 2.052 cm |
| F-LOAM식 두 단계 보정 | 69.07 ms | 2.037 cm |

</div>

반복 보정에서 두 단계 보정으로 바꾸면 프레임당 **15.45 ms**가 줄었다. 위치 오차 차이는 **0.15 mm**다. 표에 반복 측정의 분산이 없어 이 차이만으로 정확도 향상을 판단하기 어렵다.

### KITTI 주행

KITTI 11개 시퀀스, 23,201프레임, 총 22 km에서 평균 이동 오차는 **0.80%**, 평균 회전 오차는 **0.0048°/m**였다. 두 값은 주행 구간별 상대 자세 오차를 이동 거리로 나눠 집계했다. [논문 그림 3과 식 14][paper]

<figure class="post-figure">

![KITTI 시퀀스 00–04와 06–10의 F-LOAM 추정 궤적과 기준 궤적 비교.](./floam-kitti.png)

<figcaption>초록색은 추정 궤적, 빨간색은 기준 궤적이다. (c)의 시퀀스 02와 (h)의 시퀀스 08에서 두 선이 벌어진다. <a href="https://arxiv.org/pdf/2107.00822#page=4">Wang 외, 그림 2</a> 인용.</figcaption>
</figure>

## 로컬 지도와 초기 자세

[F-LOAM의 전처리][f-pre]에서는 스캔 라인을 여섯 구간으로 나눈다. 한 구간에서 모서리를 최대 20점 선택하고, 모서리와 그 주변을 제외한 점을 평면 후보로 남긴다.

- **첫 스캔** — 모서리와 평면 후보를 각각 별도 지도에 저장.
- **복셀 크기** — 모서리 지도에서 복셀의 한 변이 δ이면 평면 지도에서는 2δ로 설정. 넓은 면의 포인트 수를 더 많이 줄인다.
- **초기 자세** — 직전 두 자세에서 구한 상대 이동과 회전을 한 번 더 적용. 스캔 간격이 일정하고 같은 움직임이 이어진다고 가정한다.

지도 좌표계 기준 직전 두 자세를 `T₀`, `T₁`이라 두면 두 스캔 사이의 상대 변환은 `T₀⁻¹ T₁`이다. [다음 자세의 초기값][f-optim]은 `T₁ (T₀⁻¹ T₁)`으로 계산한다.

## 대응점 갱신

[지도 정합 코드][f-match]는 현재 특징점을 추정 자세로 옮겨 같은 종류의 지도에서 이웃 5점을 찾는다. 다섯 번째 점까지 거리가 1 m 미만인 경우에만 다음 검사를 진행한다.

- **직선** — 이웃 좌표의 공분산에서 가장 큰 고윳값이 두 번째 고윳값의 3배보다 크면, 이웃의 중심을 지나고 최대 고윳값에 대응하는 고유벡터와 평행한 직선을 채택.
- **평면** — 이웃 5점에 평면을 맞춘 뒤 한 점이라도 평면에서 0.2 m 넘게 떨어지면 제외.

[최적화 루프][f-optim]는 대응점을 새로 찾을 때마다 Ceres로 자세를 최대 4회 갱신한다. 초기에는 대응점 검색을 여러 번 반복하고, 스캔이 쌓이면 2회까지 줄인다. [지도 갱신][f-map] 때는 센서 위치를 중심으로 각 축의 ±100 m 범위만 남기고 다시 복셀 단위로 줄인다.

## 스캔 왜곡 보정

차량이 코너를 도는 동안 LiDAR가 벽을 스캔하면 양 끝을 측정할 때의 차량 방향이 서로 다르다. [F-LOAM 논문 Ⅲ-B·Ⅲ-D][paper]의 비반복 보정은 포인트별 측정 시각에 따른 좌표 변환을 두 단계에 나눠 계산한다.

1. **정합 전** — 직전 움직임으로 스캔 중 자세를 예측하고, 특징점을 하나의 기준 시각으로 옮긴다.
2. **지도 반영 전** — 정합으로 구한 자세로 키프레임의 특징점을 다시 보정해 지도에 넣는다.

정합 중에는 이 시간 보정을 매번 다시 계산하지 않는다. 대응점 검색과 자세 최적화는 반복한다.

## 공개 코드의 시간 처리

[`updatePointsToMap`과 `pointAssociateToMap`][f-optim]에서는 스캔 전체에 하나의 자세를 적용한다. 직전 두 자세로 예측한 변환은 정합의 초기값으로 쓰인다. 이 두 함수에는 논문에서 제시한 포인트별 측정 시각에 따른 2단계 보정이 들어 있지 않다.

[f-pre]: https://github.com/wh200720041/floam/blob/76e9b02e1cc1b15fb057586e49ecf4e0ad4ecd01/src/laserProcessingClass.cpp#L11-L193
[f-optim]: https://github.com/wh200720041/floam/blob/76e9b02e1cc1b15fb057586e49ecf4e0ad4ecd01/src/odomEstimationClass.cpp#L6-L85
[f-match]: https://github.com/wh200720041/floam/blob/76e9b02e1cc1b15fb057586e49ecf4e0ad4ecd01/src/odomEstimationClass.cpp#L88-L180
[f-map]: https://github.com/wh200720041/floam/blob/76e9b02e1cc1b15fb057586e49ecf4e0ad4ecd01/src/odomEstimationClass.cpp#L189-L222
[paper]: https://arxiv.org/pdf/2107.00822
