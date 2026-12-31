---
title: "A-LOAM"
slug: "a-loam"
date: "2026-12-31"
createdAt: "2026-12-31T16:57:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - LOAM
  - A-LOAM
  - Odometry
  - Mapping
summary: "A-LOAM의 특징점 선택과 Ceres 기반 스캔 정합. 직전 스캔에서 구한 상대 이동을 누적하고 지도 좌표계로 보정하는 과정."
---

[Tong Qin · Shaozu Cao, HKUST 공개 구현][a-repo] · [Zhang · Singh, LOAM 원 논문][rss]

**A-LOAM**은 [LOAM](/blog/loam/)의 스캔 정합과 지도 보정을 Eigen과 Ceres로 구현했다. 원 논문의 직선·평면 거리식을 Ceres의 잔차 함수로 옮기고, 대응점을 고정해 자세를 푼 뒤 보정한 자세로 대응점을 다시 찾는다.

<dl class="algorithm-io">
<dt>분류</dt><dd>특징 기반 3D LiDAR 오도메트리와 매핑</dd>
<dt>입력</dt><dd>회전식 LiDAR의 연속 포인트 클라우드, 채널별 수직각과 스캔 내 측정 순서</dd>
<dt>출력</dt><dd>센서의 위치(X, Y, Z)와 회전(롤, 피치, 요), 모서리·평면 특징 지도</dd>
</dl>

## 특징점 선택

[원 논문][rss]은 한 스캔 라인을 네 구간으로, [A-LOAM의 전처리][a-pre]는 여섯 구간으로 나눈다. 각 점의 앞뒤 5점씩을 모아 중심점과의 좌표 차이를 더한 뒤, 그 벡터의 길이를 제곱한다.

- **현재 스캔** — 구간마다 점수가 높은 모서리(`sharp`) 최대 2점, 낮은 평면(`flat`) 최대 4점 선택.
- **다음 스캔의 정합 기준** — 모서리(`less sharp`)는 구간당 최대 20점까지 보존. 평면 후보(`less flat`)는 모서리를 제외한 뒤 복셀 단위로 축소.

### KITTI Raw 재현

[0005 주행의 15번 프레임](/blog/loam/#특징점-재현)에 특징점 선택 코드를 NumPy로 옮겨 적용했다. HDL-64의 라인 번호 0에서 50까지 여섯 구간씩 사용하면 한 스캔에서 선택 가능한 모서리는 최대 612점, 평면은 최대 1,224점이다.

- **원본** — 123,103점
- **모서리** — 599점, 선택 한도의 97.9%
- **평면** — 1,203점, 선택 한도의 98.3%

두 집합 모두 구간별 상한에 가까웠다. 이 실험은 한 프레임에서 특징점 수만 집계했다. [원 논문의 누적 오차](/blog/loam/#원-논문의-누적-오차)는 다른 센서와 주행 구간에서 측정한 LOAM의 결과다.

## 스캔 내 측정 시각

[전처리][a-time]에서 `intensity`에는 반사 강도 대신 스캔 라인 번호와 측정 시간을 기록한다. 10 Hz LiDAR의 7번 라인에서 스캔 시작 30 ms 뒤에 얻은 점은 `7.03`으로 저장한다.

[`TransformToStart`][a-dist]는 측정 시각에 맞춰 회전과 이동을 보간할 수 있다. 공개 코드의 기본값은 `DISTORTION = 0`이므로 모든 점에 같은 상대 변환을 적용한다.

## 상대 자세와 누적 자세

[스캔 정합][a-odom]에서 현재 점을 직전 스캔 좌표계로 옮긴 뒤, 가장 가까운 점과 인접 라인의 점으로 직선 또는 평면을 구성한다.

<figure class="post-figure">

![주황색 스캔 라인과 인접한 파란색 라인에서 직선과 평면을 정의하는 점을 찾는 과정.](./loam-edge-plane.png)

<figcaption>가장 가까운 점 j를 기준으로 왼쪽은 두 점(j, l)으로 직선을, 오른쪽은 세 점(j, l, m)으로 평면을 정한다. <a href="https://www.roboticsproceedings.org/rss10/p07.pdf#page=4">Zhang·Singh, LOAM 그림 7</a> 인용.</figcaption>
</figure>

1. **대응점 검색** — 모서리는 점과 직선 사이 거리, 평면은 법선 방향 거리를 잔차로 사용.
2. **자세 최적화** — [Ceres 자동 미분][a-cost]으로 잔차의 변화율 계산. Huber 손실로 큰 잔차의 영향 제한. `DENSE_QR`로 최대 4회 반복.
3. **대응점 갱신** — 보정한 자세로 이웃을 다시 찾아 한 차례 더 최적화.

[누적 자세 계산][a-pose]에서 직전 자세를 `(R, t)`, 현재 스캔을 직전 스캔으로 옮기는 상대 변환을 `(ΔR, Δt)`라 두면 다음과 같다.

- 현재 회전 = `R · ΔR`
- 현재 위치 = `t + R · Δt`

센서가 시작 방향에서 왼쪽으로 90° 회전한 뒤 전방으로 1 m 이동했다면, 시작 좌표계에서는 Y가 1 m 늘어난다. X가 전방, Y가 왼쪽인 좌표계에서 상대 이동을 먼저 회전시키는 이유다.

## 지도 보정

<figure class="post-figure post-figure--diagram">

![지도의 마지막 자세와 이후 오도메트리로 구한 상대 변환을 잇는 시간축.](./loam-pose-transforms.png)

<figcaption>파란 구간의 마지막 지도 자세에 주황색 구간에서 누적한 상대 변환을 곱해 현재 자세를 구한다. <a href="https://www.roboticsproceedings.org/rss10/p07.pdf#page=6">Zhang·Singh, LOAM 그림 9</a> 인용.</figcaption>
</figure>

[지도 정합][a-map]에서는 오도메트리 좌표계와 지도 좌표계 사이의 변환을 따로 유지한다.

- **정합 전** — 마지막 보정 변환에 최신 오도메트리 자세를 곱해 지도 안의 초기 자세 계산.
- **정합 후** — 지도에서 구한 자세에 같은 시각의 오도메트리 자세의 역변환을 곱해 보정 변환 갱신.

지도 정합이 끝나기 전에도 최신 스캔의 자세를 지도 좌표계로 변환할 수 있다.

[a-repo]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/tree/e51f88c12b483ce42dfa219783712c7234dc8c08
[rss]: https://www.roboticsproceedings.org/rss10/p07.pdf
[a-pre]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/scanRegistration.cpp#L254-L391
[a-time]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/scanRegistration.cpp#L237-L240
[a-odom]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/laserOdometry.cpp#L278-L501
[a-pose]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/laserOdometry.cpp#L504-L505
[a-dist]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/laserOdometry.cpp#L59-L123
[a-cost]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/lidarFactor.hpp#L15-L91
[a-map]: https://github.com/HKUST-Aerial-Robotics/A-LOAM/blob/e51f88c12b483ce42dfa219783712c7234dc8c08/src/laserMapping.cpp#L140-L152
