---
title: "Point-LIO"
slug: "point-lio"
date: "2026-12-31"
createdAt: "2026-12-31T16:53:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - IMU
  - LIO
  - Odometry
summary: "포인트 시각별 상태 갱신과 IMU 포화 처리. 센서의 측정 주기, 필터 갱신 주기, 오도메트리 발행 주기의 차이."
---

**Point-LIO**는 LiDAR 포인트를 측정한 시각마다 센서의 위치와 회전을 갱신한다. [He 외, Advanced Intelligent Systems 2023](https://doi.org/10.1002/aisy.202200459)

<dl class="algorithm-io">
<dt>분류</dt><dd>포인트 단위 LiDAR·IMU 오도메트리</dd>
<dt>입력</dt><dd>측정 시각이 있는 3D 포인트, IMU 각속도와 비력, 센서 간 보정값</dd>
<dt>출력</dt><dd>위치와 회전, 속도, 각속도와 가속도 추정값, 로컬 맵</dd>
</dl>

빠른 회전에서는 한 스캔이 완성되기 전에 자세가 크게 바뀐다. 자이로가 측정 한도에 도달하면 스캔 사이의 회전량도 작게 추정된다. 논문은 포인트별 갱신과 IMU 관측 모델을 각각 이 두 문제에 적용했다.

## 포인트별 상태 갱신

[FAST-LIO2](/blog/fast-lio2/)는 스캔 안의 포인트를 기준 시각으로 모아 자세를 보정한다. Point-LIO는 각 포인트가 측정된 시각의 자세로 정합한다.

1. LiDAR와 IMU의 측정 시각을 같은 시간축에 놓는다. 공개 구현은 한 묶음으로 수신한 포인트를 시간순으로 정렬하고 같은 시각의 포인트를 함께 처리한다.
2. 직전 갱신 시각과 다음 측정 시각 사이의 간격만큼 상태를 예측한다.
3. **IMU 관측** — 측정한 각속도·비력과 현재 상태에서 예상한 센서 출력의 차이로 보정한다.
4. **LiDAR 관측** — 해당 시각의 자세로 포인트를 지도에 옮긴다. 주변 평면까지의 수직 거리를 잔차로 사용한다.

<figure class="post-figure">

![Point-LIO가 측정 순서에 따라 LiDAR와 IMU의 잔차를 각각 계산해 상태를 갱신하는 흐름](./point-lio-update.png)

<figcaption>위쪽 LiDAR 경로에서는 대응 평면을 찾은 점으로 자세를 보정한다. 아래쪽 IMU 경로에서는 잔차를 구하기 전에 포화 여부를 검사한다. <a href="https://chennan.site/files/AIS-Point.pdf#page=3">© 2023 He 외, 그림 1</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · PNG 변환.</figcaption>
</figure>

한 점이 평면 안에서 어느 방향으로 움직였는지는 수직 거리만으로 구별하기 어렵다. 서로 다른 방향의 평면을 연속해서 관측하면 이동과 회전을 제약하는 정보가 늘어난다. [측정 시각별 처리 코드](https://github.com/hku-mars/Point-LIO/blob/point-lio-with-grid-map/src/laserMapping.cpp#L555-L690)

## IMU 포화

자이로의 측정 한도를 넘는 회전이 계속되면 센서 출력은 상한에 머문다. 이 값을 그대로 적분하면 실제 회전각보다 작게 추정한다.

Point-LIO 논문의 운동 모델은 **각속도와 가속도도 추정 상태에 포함**한다. 짧은 시간 동안 두 값이 연속적으로 변한다고 가정하고 IMU와 LiDAR로 예측을 보정한다.

- **정상 축** — IMU 측정값에서 예측값과 바이어스를 뺀 잔차를 반영한다.
- **포화 축** — 공개 구현에서 포화 검사를 켜면 절댓값이 설정 한도의 99% 이상인 축을 표시하고 해당 잔차를 0으로 둔다.
- **포화가 길어지는 구간** — 유효한 LiDAR 대응도 부족하면 운동 모델에 의존하는 시간이 길어져 오차가 커질 수 있다.

[축별 포화 검사](https://github.com/hku-mars/Point-LIO/blob/point-lio-with-grid-map/src/Estimator.cpp#L313-L356) · [원 논문](https://onlinelibrary.wiley.com/doi/full/10.1002/aisy.202200459)

## 회전대 실험

### 출력 빈도와 대역폭

[논문 5.4절, 표 2](https://onlinelibrary.wiley.com/doi/full/10.1002/aisy.202200459)에서는 실내 회전대의 각속도를 바꿔 가며 LiDAR 패킷을 100 Hz로 수집했다. 비교 대상인 FAST-LIO2는 패킷을 둘로 나눠 처리했다.

<div class="post-compact-table">

| 방식 | 초당 자세 출력 수 | 요 응답 대역폭 |
| --- | ---: | ---: |
| FAST-LIO2 | 200 | 100 Hz |
| Point-LIO | 6,955 | 150 Hz 초과 |

</div>

초당 6,955회는 추정치를 내보낸 횟수다. 실제 회전을 얼마나 빠르게 따라가는지는 별도로 측정했다. 기준 장비인 Vicon의 기록 주파수가 300 Hz여서 150 Hz를 넘어선 대역폭의 정확한 상한은 측정하지 못했다.

### 자이로 포화

같은 논문의 Satu-1 실험에서는 자이로 한도가 35 rad/s인 장치를 최대 75 rad/s까지 회전시켰다. Vicon 기준 회전 RMSE는 **4.60°**, 위치 RMSE는 **0.233 m**였다. 저자들은 Y축의 위치 오차가 컸던 원인으로 해당 방향의 기하 제약 부족을 들었다. [논문 5.5.1절, 그림 10](https://onlinelibrary.wiley.com/doi/full/10.1002/aisy.202200459)

<figure class="post-figure">

![실내 회전 실험 환경, Point-LIO가 복원한 지도, 회전 중 카메라 영상](./point-lio-spin.png)

<figcaption>왼쪽은 실험실의 네 방향, 가운데는 회전 중 복원한 지도다. 오른쪽 두 장은 센서와 함께 회전한 카메라 영상이다. <a href="https://chennan.site/files/AIS-Point.pdf#page=12">© 2023 He 외, 그림 10</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · PNG 변환.</figcaption>
</figure>

### 초기 각속도

앞선 실험에서는 추적을 시작한 뒤 회전 속도를 높였다. 연구진은 이미 회전 중인 장치에서도 추적을 시작해 초기 각속도의 영향을 측정했다. [논문 표 3](https://chennan.site/files/AIS-Point.pdf#page=13)에서 34.85 rad/s로 시작했을 때의 회전 RMSE는 18.7°였다. 자이로 한도를 넘긴 37.68 rad/s에서는 추적에 실패했다.

<figure class="post-figure">

![추정 시작 시의 각속도를 6.28 rad/s에서 37.68 rad/s까지 바꾼 일곱 회전 실험의 지도 비교](./point-lio-initial-rate.png)

<figcaption>아래쪽 가운데 34.85 rad/s에서는 방의 윤곽이 남았다. 오른쪽 37.68 rad/s에서는 추정 궤적이 회전축에서 벗어났다. <a href="https://chennan.site/files/AIS-Point.pdf#page=13">© 2023 He 외, 그림 12</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · PNG 변환.</figcaption>
</figure>

## 기록과 출력 주기

- **측정 시각** — 여러 포인트가 패킷 수신 시각 하나만 공유하면 패킷 내부의 움직임을 시간순으로 복원하기 어렵다.
- **포화 한도** — `satu_gyro`와 `satu_acc`를 센서 측정 범위에 맞춘다. `acc_norm`은 정지 상태에서 측정한 중력 가속도의 크기다. 단위가 g이면 약 1, m/s²이면 약 9.81이다.
- **출력 주기** — 필터는 한 패킷 안에서도 여러 번 갱신된다. 외부에서 관측하는 주기는 패킷 전달 주기와 `publish_odometry_without_downsample` 설정의 영향도 받는다.

[공식 설정 예시](https://github.com/hku-mars/Point-LIO/blob/point-lio-with-grid-map/config/avia.yaml) · [LIO 방식 비교](/blog/lio/#추정-방식)
