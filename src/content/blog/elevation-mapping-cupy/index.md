---
title: "Elevation Mapping"
slug: "elevation-mapping-cupy"
date: "2026-11-30"
category: "Perception"
tags: [Elevation Mapping, CuPy, CUDA, GridMap, Terrain Perception]
summary: "GPU로 갱신하는 2.5D 고도 지도와 Gazebo 계단 실험."
---

고도 지도는 로봇 주변의 각 XY 셀에 **지면 높이와 불확실성**을 저장한다. 평면 점유 지도에서 놓치기 쉬운 계단 단과 경사를 읽을 수 있다. 한 셀에 높이 하나를 저장하므로 층이 겹치는 건물은 전역 3D 지도로, 발밑 지형은 지역 고도 지도로 다룰 수 있다.

## GPU 지도 갱신

Elevation Mapping CuPy는 LiDAR와 깊이 카메라의 점군을 지도 좌표계로 옮긴 뒤, 점과 셀 단위 계산을 GPU에서 병렬로 수행한다. ROS는 센서 입력을 받고 결과를 GridMap으로 발행한다. [Elevation Mapping for Locomotion and Navigation using GPU](https://arxiv.org/html/2204.12876), [공개 코드](https://github.com/leggedrobotics/elevation_mapping_cupy)

<figure class="post-figure">

![센서와 ROS에서 받은 데이터가 GPU 고도 지도와 평면 분할로 이어지는 구성](./elevation-mapping-architecture.png)

<figcaption>발표 자료의 ROS·CuPy 처리 구성도.</figcaption>
</figure>

| 처리 | 쓰임 |
| --- | --- |
| 높이 갱신과 보정 | 관측값과 기존 높이를 분산에 따라 합치고, 지면이 이중으로 쌓이는 수직 드리프트를 보정한다. |
| 높은 점 제외와 층 겹침 정리 | 천장이나 돌출물 표본을 제외하고, 로봇 근처에 남은 다른 층의 높이를 정리한다. |
| 광선 추적 | 최신 관측과 충돌하는 이전 높이를 지우고, 광선만 통과한 셀에는 높이 상한을 기록한다. |
| 주행 가능성 | CNN으로 주변 높이 형상을 평가한다. 최솟값 필터와 평활화로 지도를 다듬고 평면 분할로 디딤면 후보를 뽑는다. |

논문은 Jetson Xavier에서 약 4.3만 점을 처리하는 데 **6.86ms**를 보고했다. 센서별 지도 갱신 빈도는 다운샘플링한 RealSense 점군 49.4Hz, 원본 16.1Hz, RoboSense Bpearl 19.99Hz였다. [논문 실험 결과](https://arxiv.org/html/2204.12876#S3)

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

이 장면에서 깊이 카메라는 가까운 계단 단을 촘촘히 채웠고, LiDAR는 주변을 넓게 관측했다. 합친 점군으로 지도 격자를 갱신했다.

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
