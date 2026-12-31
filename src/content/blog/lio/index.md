---
title: "LIO (LiDAR–Inertial Odometry)"
slug: "lio"
date: "2026-11-21"
createdAt: "2026-11-21T09:32:31+09:00"
updated: "2026-12-31"
category: "Perception"
tags:
  - LiDAR
  - IMU
  - LIO
  - Odometry
  - ROS 2
summary: "FAST-LIO·FAST-LIO2·Point-LIO·LIO-SAM의 관측 단위와 상태 추정 방식. Office1의 100 ms 구간에서 회전 보정과 평면 정합 전후 비교."
---

**LIO**는 IMU로 움직임을 예측하고 LiDAR 관측으로 위치와 자세를 보정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>LiDAR·IMU 융합 오도메트리</dd>
<dt>입력</dt><dd>3D 포인트 클라우드, 각속도와 비력(가속도계 측정값), 측정 시각, 센서 간 변환과 시간 오프셋</dd>
<dt>출력</dt><dd>위치와 자세, 속도, 자이로·가속도계 바이어스</dd>
</dl>

## 추정 방식

<div class="post-compact-table">

| 방법 | LiDAR 관측 | 상태 갱신 |
| --- | --- | --- |
| [FAST-LIO](/blog/fast-lio/) | 모서리·평면 특징 | 반복 EKF |
| [FAST-LIO2](/blog/fast-lio2/) | 포인트와 로컬 평면 | 반복 EKF |
| [Point-LIO](/blog/point-lio/) | 측정 시각별 포인트 | 포인트 단위 EKF |
| [LIO-SAM](/blog/lio-sam/) | 키프레임의 모서리·평면 특징 | 팩터 그래프 |

</div>

EKF는 확장 칼만 필터다. 반복 EKF는 같은 관측으로 자세를 조금씩 고칠 때마다 보정된 자세에서 관측식을 다시 선형화한다. 팩터 그래프는 여러 시점의 상태를 연결하고 각 측정과 일치하도록 함께 조정한다.

### 로컬 맵과 루프 클로저

- [FAST-LIO2][fast-lio2-code]는 센서 주변의 포인트를 증분 k-d 트리(ikd-Tree)에 저장한다. 새 스캔을 정합한 뒤 포인트를 추가하고 로컬 맵 범위를 벗어난 영역을 제거한다.
- [LIO-SAM][lio-sam-code]은 여러 IMU 샘플을 사전적분해 LiDAR 정합 결과와 결합한다. 지도 최적화에는 키프레임 간 상대 자세를 사용한다. [재방문을 확인하면](/blog/loop-closure/) 과거 키프레임과 현재 키프레임 사이에 루프 제약을 추가해 궤적을 다시 최적화한다.
- [KISS-ICP](/blog/kiss-icp/)는 직전 LiDAR 상대 변환으로 다음 자세를 예측한다. LIO에서는 스캔 사이의 IMU 측정값을 적분해 회전과 속도 변화를 반영한다.

## Office1 측정 구간

[Elevator-LIO Dataset · Office1][office1]에서 센서가 빠르게 회전한 구간을 선택했다. 이 구간에서는 자이로 기반 회전 보정과 연속 두 스캔의 정합을 따로 측정했다. 같은 데이터셋에서 승강기와 로봇의 수직 운동을 분리하는 방법은 [Elevator-LIO](/blog/elevator-lio/)에 정리했다.

| 항목 | 측정값 |
| --- | ---: |
| 스캔 구간 | 83.360–83.460 s |
| LiDAR 패킷 | 5개 |
| IMU 샘플 | 20개 |
| 자이로 적분 회전량 | 14.8° |

![Office1 IMU의 각속도와 가속도계 측정값. 음영은 83.360–83.460초 스캔 구간.](./office1-imu.png)

*음영 구간 100 ms의 평균 회전 속도는 약 148°/s다. Zhang 외, [Office1][office1] · [CC BY 4.0][cc-by]*

<div id="imu-propagation" class="post-heading-anchor" aria-hidden="true"></div>
<div id="imu-전파" class="post-heading-anchor" aria-hidden="true"></div>

## IMU 예측

1. **초기 상태**　직전 LiDAR 관측으로 보정한 위치·회전·속도와 IMU 바이어스.
2. **회전**　자이로 측정값에서 바이어스를 뺀 뒤 샘플 간격에 따라 적분.
3. **가속도**　가속도계 바이어스 제거 → 오도메트리 좌표계로 회전 → 중력 벡터 합산.
4. **속도·위치**　가속도를 적분해 속도 갱신. 직전 속도와 구간 내 가속도로 위치 갱신.

기울기 오차가 남으면 중력의 일부가 수평 가속도로 섞인다. 오차가 적분되면서 속도와 위치 추정도 함께 틀어진다. [FAST-LIO2 IV-A][fast-lio2-model] · [LIO-SAM III-B][lio-sam-imu]

<div id="scan-deskewing" class="post-heading-anchor" aria-hidden="true"></div>

## 스캔 왜곡 보정

회전축에서 5 m 떨어진 정지점은 센서가 제자리에서 14.8° 회전할 때 센서 좌표계에서 약 **1.29 m** 이동한다. 한 스캔에 들어 있는 점도 측정 시각에 따라 서로 다른 자세에서 관측된다.

- `T_i`　점 pᵢ를 측정한 시각의 LiDAR 자세
- `T_end`　스캔 종료 시각의 LiDAR 자세
- **좌표 변환**　IMU 자세와 LiDAR→IMU 외부 보정값으로 각 시각의 LiDAR 자세를 구하고, 모든 점을 스캔 종료 좌표계로 변환. [FAST-LIO2 IV-A.2][fast-lio2-deskew]

```text
p_end = inv(T_end) · T_i · p_i
```

![Office1의 같은 스캔에 자이로 회전 보정을 적용한 전후 비교.](./office1-deskew.png)

*왼쪽은 원본, 오른쪽은 자이로로 추정한 회전 성분만 보정한 결과다. 두 그림의 축척은 같다.*

<div id="point-to-plane-registration" class="post-heading-anchor" aria-hidden="true"></div>

## LiDAR 정합

[Point-to-plane ICP](/blog/icp/#정합-방식)는 현재 점 p와 기준 평면 사이의 수직 거리를 줄인다. 평면 위의 점을 q, 단위 법선을 n으로 두면 부호가 있는 잔차는 **r = nᵀ(p − q)**다.

- **입력**　회전 왜곡을 보정한 Office1 연속 두 스캔.
- **초기값**　자이로로 구한 상대 회전, 이동 0 m.
- **평가**　같은 대응점 2,097쌍에서 수직 거리 절댓값의 중앙값 **3.0 cm → 1.3 cm**.

이 값은 두 스캔이 관측한 평면의 정합 오차다. 센서 위치의 절대 오차나 위 네 추정기의 주행 정확도는 이 실험으로 판단할 수 없다.

![Office1의 같은 평면을 관측한 연속 두 스캔. 정합 후 두 포인트 클라우드 사이의 간격이 줄어든다.](./office1-registration.png)

*자이로 초기값 적용 후(왼쪽)와 평면 정합 후(오른쪽). 두 스캔이 함께 관측한 평면 한 곳을 확대했다.*

### 복도에서의 관측 제약

- **벽에 수직인 이동**　벽까지의 거리가 변하므로 잔차로 이동량을 추정할 수 있다.
- **벽에 평행한 이동**　벽까지의 거리가 일정하다. 양옆 벽과 바닥만 보이면 복도 진행 방향의 이동량을 보정하기 어렵다.
- **복도 끝 벽**　진행 방향과 평행한 법선을 가진 면이 관측되면 전후 이동량에도 제약이 생긴다. [LION][lion]

![벽을 따라 점이 이동하는 동안 점에서 벽까지의 수직 잔차가 일정하게 유지되는 모습.](./point-plane.png)

<div id="state-update" class="post-heading-anchor" aria-hidden="true"></div>

## 상태 갱신

[FAST-LIO2 논문 IV-B][fast-lio2-update] · [주행 실험][fast-lio2-demo]

1. **예측**　IMU 측정값으로 스캔 끝의 상태와 오차 공분산 계산.
2. **관측**　예측 자세로 옮긴 각 점 주변에서 로컬 맵의 평면 추정.
3. **보정**　IMU 예측의 불확실성과 점·평면 잔차를 함께 반영해 반복 갱신. 위치와 회전의 보정이 속도와 바이어스 추정에도 전달된다.
4. **지도 갱신**　보정된 자세로 새 점을 로컬 맵에 추가. 다음 IMU 적분은 갱신된 상태에서 시작.

## 시간 동기화와 외부 보정

- **시각 단위**　ROS bag의 `time`, `t`, `offset_time` 필드가 초·마이크로초·나노초 중 어느 단위인지 확인.
- **기준 시각**　패킷 또는 스캔의 시작·종료 시각, 각 점의 상대 시각, IMU 시계의 오프셋 확인. 148°/s로 회전할 때 10 ms 동안 자세 차이는 약 1.48°.
- **외부 보정**　LiDAR에서 IMU로 가는 변환의 방향, 축 정의, 두 센서 원점 사이 거리 확인. [FAST-LIO 입력 설정][fast-lio-input] · [LI-Init][li-init]

[fast-lio2-code]: https://github.com/hku-mars/FAST_LIO
[lio-sam-code]: https://github.com/TixiaoShan/LIO-SAM
[fast-lio2-model]: https://arxiv.org/html/2107.06829#S4.SS1
[fast-lio2-deskew]: https://arxiv.org/html/2107.06829#S4.SS1.SSS2
[fast-lio2-update]: https://arxiv.org/html/2107.06829#S4.SS2
[fast-lio2-demo]: https://youtu.be/2OvjGnxszf8
[lio-sam-imu]: https://arxiv.org/html/2007.00258#S3.SS2
[lion]: https://arxiv.org/html/2102.03443#Ch0.S3.SS2
[office1]: https://huggingface.co/datasets/xiaofan0100/Elevator-LIO-Dataset/blob/main/Office1.bag
[cc-by]: https://creativecommons.org/licenses/by/4.0/
[fast-lio-input]: https://github.com/hku-mars/FAST_LIO#3-directly-run
[li-init]: https://arxiv.org/abs/2202.11006
