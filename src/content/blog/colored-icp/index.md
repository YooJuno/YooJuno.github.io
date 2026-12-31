---
title: "Colored ICP"
slug: "colored-icp"
date: "2026-12-31"
createdAt: "2026-12-31T16:57:15+09:00"
category: "Perception"
tags:
  - LiDAR
  - ICP
  - Registration
  - RGB-D
summary: "평면 위의 미끄러짐을 줄이는 색상 잔차. Open3D의 다중 해상도 정합과 LiDAR에 카메라 색을 입힐 때의 조건."
---

**Colored ICP**는 두 포인트 클라우드에서 표면까지의 거리와 표면을 따라 변하는 밝기를 함께 사용해 상대 자세를 추정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>기하·광도 오차를 이용한 3D 정합</dd>
<dt>입력</dt><dd>각 점에 RGB가 있는 두 포인트 클라우드, 기준 표면의 법선, 초기 변환</dd>
<dt>출력</dt><dd>두 포인트 클라우드를 정렬하는 회전 R과 이동 t</dd>
</dl>

## 평면 위의 이동

[Open3D 예제](https://www.open3d.org/docs/latest/tutorial/pipelines/colored_pointcloud_registration.html)에는 초록색 삼각형이 그려진 평면이 있다. [Point-to-Plane ICP](/blog/point-to-plane-icp/)로 두 평면을 겹치면 삼각형의 위치가 서로 어긋난다. 평면을 따라 이동해도 수직 거리는 그대로이기 때문이다.

삼각형의 한 변을 가로지르면 밝기가 달라진다. 이때 변을 가로지르는 이동을 측정할 수 있다. 한 변과 평행한 이동까지 구하려면 다른 방향의 변도 보여야 한다.

<figure class="post-figure">

<div class="post-figure-pair">

![Point-to-Plane ICP로 맞춘 평면에서 초록색 삼각형의 변이 두 겹으로 보이는 결과](./plane-only.png)

![Colored ICP로 맞춘 뒤 두 스캔의 삼각형이 겹친 결과](./plane-color.png)

</div>

<figcaption>① Point-to-Plane ICP에서는 삼각형의 꼭짓점이 두 곳에 남는다. ② Colored ICP에서는 밝기 변화가 큰 세 변을 따라 두 스캔이 겹친다. <a href="https://www.open3d.org/docs/latest/tutorial/pipelines/colored_pointcloud_registration.html">Open3D, Colored point cloud registration</a></figcaption>
</figure>

## 대응점과 밝기

1. **3D 대응**　현재 포인트를 기준 좌표계로 옮긴 위치 x에서 가장 가까운 기준 포인트 q를 찾는다.
2. **접평면 투영**　q의 단위 법선 n을 따라 x를 접평면에 투영해 u를 구한다.
3. **밝기 추정**　q 주변 포인트의 위치와 밝기로 접평면 위의 밝기 기울기 g를 구한다. q에서 u로 이동했을 때의 밝기 변화를 `gᵀ(u − q)`로 근사한다.
4. **자세 갱신**　평면까지의 거리와 밝기 차이에 각각 가중치를 두고, 두 잔차의 제곱합을 줄이는 회전과 이동을 계산한다.

```text
r_g = nᵀ(x − q)
u   = x − r_g n
r_c = I(q) + gᵀ(u − q) − I(x)
E   = λ Σ r_g² + (1 − λ) Σ r_c²
```

`I(x)`는 현재 포인트가 가진 밝기다. [Open3D의 C++ 구현](https://github.com/isl-org/Open3D/blob/main/cpp/open3d/pipelines/registration/ColoredICP.cpp)은 RGB 세 채널의 산술평균을 쓴다. 두 색의 평균 밝기가 같으면 색조가 달라도 이 잔차에는 차이가 나타나지 않는다.

<figure class="post-figure">

![동일한 실내 스캔을 CZK와 Colored ICP로 정합한 결과와 각 표면 복원 결과](./projection.jpg)

<figcaption>위쪽 빨간 사각형에서 두 스캔의 경계가 어긋나면 아래쪽 복원 결과에 표면이 중복된다. 오른쪽은 색과 기하 오차를 함께 최소화한 결과다. <a href="https://vladlen.info/papers/colored-point-cloud-registration.pdf#page=5">Park 외, 2017, 그림 1</a></figcaption>
</figure>

## 논문의 초기 자세 실험

[Park·Zhou·Koltun, *Colored Point Cloud Registration Revisited* (2017)](https://vladlen.info/publications/colored-point-cloud-registration-revisited/)은 초기 회전과 이동에 각각 오차를 주고 정합 후의 RMSE를 비교했다.

- **TUM RGB-D**　실내 시퀀스 4개에서 30% 이상 겹치는 구간을 추출했다. 기하 오차만 최소화할 때보다 밝기 오차를 함께 쓸 때 초기 자세 변화에 더 안정적이었다.
- **Cathedral**　실외 컬러 LiDAR 스캔 7개를 사용했다. 초기 회전을 40° 틀거나 위치를 6 m 옮긴 경우에도 정합 오차가 작았다. [논문 7.1절](https://vladlen.info/papers/colored-point-cloud-registration.pdf#page=6)

40°와 6 m는 이 장면에서 각각 시험한 값이다. 무늬가 없는 벽에서는 평면을 따라 움직여도 밝기가 거의 변하지 않는다.

## 다중 해상도 정합

Open3D의 `DemoColoredICPPointClouds` 예제는 큰 복셀로 한 번 정렬한 뒤 그 결과를 다음 단계의 초기 자세로 사용한다.

<div class="post-compact-table">

| 복셀 크기 | 법선 탐색 반경 | 최대 반복 |
| ---: | ---: | ---: |
| 4 cm | 8 cm | 50회 |
| 2 cm | 4 cm | 30회 |
| 1 cm | 2 cm | 14회 |

</div>

각 단계에서 최대 대응 거리는 복셀 크기와 같다. 위 수치는 실내 예제 설정이다. 실외 LiDAR는 물체가 멀어질수록 포인트 간격이 넓어져, 같은 반경 안에서 법선을 구할 이웃이 부족해질 수 있다.

<figure class="post-figure">

![건물 전면과 도로를 여러 위치에서 촬영한 컬러 LiDAR 정합 결과](./cathedral.jpg)

<figcaption>Cathedral 데이터의 컬러 LiDAR 스캔 7개를 정합한 결과. 도로와 건물 외벽이 여러 스캔에 걸쳐 이어진다. <a href="https://vladlen.info/papers/colored-point-cloud-registration.pdf#page=7">Park 외, 2017, 그림 3</a></figcaption>
</figure>

## LiDAR와 카메라

[카메라 투영](/blog/lidar-camera-projection/#카메라-투영)으로 색을 입힌 LiDAR 스캔 두 개를 정합할 때는 포인트에 기록된 RGB가 동일한 표면의 관측인지 확인한다.

- **가림**　같은 픽셀 뒤에 놓인 배경 포인트에 앞쪽 차량의 색이 묻을 수 있다. 카메라 기준 깊이로 가시성을 확인한다.
- **시각 차이**　주행 중 카메라와 LiDAR의 측정 시각이 다르면 정지한 물체의 경계에도 색이 밀린다. [시간 동기화](/blog/lidar-camera-projection/#5-시간-동기화)
- **노출 변화**　조명·그림자·반사에 따라 같은 표면의 밝기가 달라질 수 있다. 동일한 초기 자세에서 기하 정합 결과와 비교한다.

높이나 거리에 따라 화면에서 임의로 입힌 색은 센서가 관측한 표면 색과 구분해야 한다.
