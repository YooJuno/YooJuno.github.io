---
title: "Elevation Mapping"
slug: "elevation-mapping-cupy"
date: "2026-11-30"
createdAt: "2026-11-30T16:52:58+09:00"
category: "Perception"
tags: [Elevation Mapping, CuPy, CUDA, GridMap, Terrain Perception]
summary: "점군을 2.5D 고도 지도로 합치는 계산, 광선 추적, 평면 분할과 Gazebo 계단 실험."
---

고도 지도는 로봇 주변의 각 XY 셀에 **지면 높이와 불확실성**을 저장한다. 평면 점유 지도에서 놓치기 쉬운 계단 단과 경사를 읽을 수 있다. 한 셀에 높이 하나를 저장하므로 층이 겹치는 건물은 전역 3D 지도로, 발밑 지형은 지역 고도 지도로 다룰 수 있다.

## GPU 지도 갱신

Elevation Mapping CuPy는 점군과 로봇 자세를 받아 각 점을 지도 좌표계에 맞춘다. 센서가 앞을 보는 동안에도 지도는 로봇을 따라 움직이므로, 아직 지도 안에 있는 주변 지형을 여러 관측에 걸쳐 누적할 수 있다. 점 좌표 변환과 셀 갱신은 CuPy의 CUDA 커널로 병렬 처리하고, ROS GridMap은 설정한 주기에 따라 발행한다. [Elevation Mapping for Locomotion and Navigation using GPU](https://arxiv.org/html/2204.12876), [공개 코드](https://github.com/leggedrobotics/elevation_mapping_cupy)

<figure class="post-figure">

![센서와 ROS에서 받은 데이터가 GPU 고도 지도와 평면 분할로 이어지는 구성](./elevation-mapping-architecture.png)

<figcaption>발표 자료의 ROS·CuPy 처리 구성도.</figcaption>
</figure>

### 높이와 분산

새 점의 높이 p와 기존 셀 높이 h는 각각의 분산 vₚ, vₘ으로 가중 평균한다. 갱신 높이는 **(vₚ × h + vₘ × p) / (vₘ + vₚ)**, 갱신 분산은 <strong>vₘ × vₚ / (vₘ + vₚ)</strong>다. 관측 분산은 센서까지 거리의 제곱에 비례하므로 먼 점은 가까운 점보다 셀 높이를 적게 바꾼다. 같은 셀을 여러 번 관측하면 분산이 줄고, 관측이 끊기면 시간이 지날수록 분산을 늘린다.

계단 모서리에서는 단의 위아래에서 반사된 점이 같은 XY 셀에 떨어질 수 있다. 논문 구현은 한 셀에 점이 조밀하게 들어오면 현재 높이보다 낮은 점을 제외해 경계가 중간 높이로 뭉개지는 현상을 줄인다. 큰 높이 차의 이상치도 마할라노비스 거리로 걸러낸다. [셀 갱신과 경계 처리](https://arxiv.org/html/2204.12876#S2.SS3)

### 드리프트, 가려진 셀, 층 겹침

| 상황 | 지도 갱신 |
| --- | --- |
| 지면이 두 높이에 쌓임 | 주행 가능성이 높은 평탄한 셀에서 새 점과 기존 지도의 높이 차를 평균 내고, 지도 전체의 수직 드리프트를 보정한다. |
| 치워진 장애물이 남음 | 센서에서 새 관측점까지 그은 광선이 오래된 표면 아래를 지나면 삭제 후보로 표시한다. 마지막 관측 시각과 광선이 표면을 통과하는 각도도 확인한다. |
| 턱 뒤 지면이 가려짐 | 광선이 지났지만 표면을 직접 보지 못한 셀에 광선의 높이를 기록한다. 이 값은 지면이 있을 수 있는 **높이의 상한**이다. |
| 천장이나 다른 층이 겹침 | 거리별 높이 한계를 넘는 점은 입력에서 제외한다. 이전 층에서 남은 높이는 로봇 근처에서 현재 로봇 높이와 큰 차이가 나면 별도로 지운다. |

입력에서 천장 점을 걸러내는 방식과 이미 쌓인 다른 층의 셀을 지우는 방식이 모두 필요하다. 계단을 오르면 이전 층의 관측이 현재 로봇 주변에 XY 위치가 겹친 채 남을 수 있기 때문이다. [드리프트·가시성·층 겹침](https://arxiv.org/html/2204.12876#S2.SS4) · [높이 상한](https://arxiv.org/html/2204.12876#S2.SS8)

### 디딤면으로 변환

최솟값 필터는 가려진 셀 주변 경계에서 낮은 높이를 찾아 채운다. 평활화는 격자의 작은 요동을 줄여 경사와 표면 법선 계산을 돕는다. 공개 코드의 평활화 예제는 최솟값 레이어에 3×3 평균 필터를 두 번 적용한다. 평면 분할은 이어진 셀을 묶은 뒤 **평면의 바깥 경계와 내부 구멍**을 다각형으로 추출한다. 보행 계획기는 이 경계를 발을 놓을 수 있는 후보 영역으로 사용한다. 별도의 CNN 레이어는 높이 패턴을 보고 지역 경로 계획에 쓸 주행 가능성 값을 계산한다. [논문 후처리](https://arxiv.org/html/2204.12876#S2.SS9) · [공개 평활화 구현](https://github.com/leggedrobotics/elevation_mapping_cupy/blob/main/elevation_mapping_cupy/script/elevation_mapping_cupy/plugins/smooth_filter.py)

### 처리 시간

논문은 Jetson Xavier에서 **10 × 10m, 해상도 4cm**인 지도를 사용했다. Bpearl의 43,017점을 처리한 항목별 계산 시간 합계는 **6.857ms**였다. 가장 오래 걸린 항목은 주행 가능성 필터(4.102ms)였다. 이 표와 별도로 센서 스트림에 따른 지도 갱신 빈도도 측정했다. [논문 성능 측정](https://arxiv.org/html/2204.12876#S3.SS2)

| 점군 입력 | 센서 빈도 | 지도 갱신 빈도 |
| --- | ---: | ---: |
| RealSense 다운샘플링, 약 6천 점 | 60Hz | 49.4Hz |
| RealSense 원본, 약 41만 점 | 60Hz | 16.1Hz |
| Bpearl 원본, 약 4.3만 점 | 20Hz | 19.99Hz |

## Gazebo 계단 실험

실내 층간 이동 프로젝트에서 3D 매핑과 Go2 고도 지도 작업을 진행했다. 계단의 지형 표현은 Unitree B2의 전·후방 깊이 카메라와 3D LiDAR 좌표 변환을 반영한 Gazebo에서 따로 검증했다.

<figure class="post-figure">

![Gazebo 계단 앞에 놓인 Unitree B2 실험 모델](./gazebo-stair-scene.png)

<figcaption>Gazebo 계단과 B2 실험 모델.</figcaption>
</figure>

<details>
<summary>기본형 B2 설명 이미지</summary>

<figure class="post-figure">

![추가 센서 마스트가 없는 기본형 B2가 계단 앞에 놓인 장면](./b2-base-stair-illustration.jpg)

<figcaption>추가 센서 마스트를 제거한 AI 편집본.</figcaption>
</figure>

</details>

### 점군과 고도 지도

센서 좌표 변환을 적용한 점군에서 주변 구조가 같은 지도 좌표에 놓이는지 확인한 뒤, 높이 레이어에 계단의 각 단이 나뉘는지 봤다. 이 장면에서는 깊이 카메라의 좁고 조밀한 점군이 가까운 계단 단을 더 자세히 보여줬고, LiDAR는 주변의 더 넓은 영역을 잡았다.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![센서 좌표를 맞춘 뒤 RViz에 표시한 점군](./gazebo-sensor-point-cloud.png)

<figcaption>센서 좌표를 맞춘 점군.</figcaption>
</figure>

<figure class="post-figure">

![주변 장애물과 계단이 높이별 색으로 나타난 격자](./gazebo-robot-centric-grid.png)

<figcaption>점군으로 갱신한 로봇 중심 고도 지도.</figcaption>
</figure>

</div>

<figure class="post-figure">

![각 계단 단이 서로 다른 색으로 구분된 RViz 고도 지도](./rviz-stair-elevation.png)

<figcaption>노면과 계단의 각 단이 높이별로 구분된다.</figcaption>
</figure>

### 평면과 경계

고도 지도에서 높이 값이 비슷한 부분을 읽는 것과, 발이 닿을 수 있는 면의 범위를 구하는 것은 별개의 처리다. RViz에서는 평면 분할 레이어로 단과 바닥이 분리되는지 보고, 경계 레이어에서 디딤면의 끝이 표시되는지 확인했다.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![계단 디딤면과 주변 바닥을 여러 평면으로 분할한 화면](./rviz-stair-plane-segments.png)

<figcaption>계단 디딤면과 주변 바닥의 평면 분할.</figcaption>
</figure>

<figure class="post-figure">

![계단과 주변 바닥에서 추출한 평면 경계선](./rviz-stair-plane-boundaries.png)

<figcaption>발을 디딜 범위를 판단하는 데 쓸 수 있는 평면 경계.</figcaption>
</figure>

</div>

### 지도 범위

로봇이 이동하자 계단 일부가 지역 격자의 가장자리로 밀려났다. 지도 밖 지형은 지역 지도에서 조회할 수 없고, 지도 안에서는 관측 시각과 불확실성에 따라 높이를 갱신한다. 여기까지는 Gazebo에서 확인한 지도 출력이다.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![계단 전체가 로봇 중심 지도 안에 들어온 모습](./rviz-stairs-in-local-map.png)

<figcaption>계단 전체가 지역 지도 안에 있을 때.</figcaption>
</figure>

<figure class="post-figure">

![로봇이 이동한 뒤 지역 지도 가장자리에 계단 일부만 남은 모습](./rviz-local-map-after-motion.png)

<figcaption>이동 후 지도 가장자리에 남은 계단 일부.</figcaption>
</figure>

</div>

보행 제어에서 지도를 활용하는 방식은 [Deep Tracking Control](/blog/deep-tracking-control/)과 [Phase-Guided Terrain Traversal](/blog/phase-guided-terrain-traversal/)에서 다뤘다.
