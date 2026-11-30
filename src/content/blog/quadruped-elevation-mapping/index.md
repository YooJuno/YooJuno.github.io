---
title: "4족 로봇의 3D 지도와 계단 고도 지도 검증"
slug: "quadruped-elevation-mapping"
date: "2026-11-30"
category: "Perception"
tags: [3D SLAM, Elevation Mapping, Gazebo, Go2, Unitree B2]
summary: "B2 센서 배치를 반영한 Gazebo 실험에서 계단 고도 지도, 평면 분할, 지도 갱신 결과를 확인했다."
---

4족 로봇이 계단에 접근하려면 건물 안에서 자기 위치를 파악하고, 주변 지형의 높낮이를 알아야 한다. 3D Navigation 프로젝트에서 **환경의 3D 매핑**과 **Go2용 Elevation Mapping**을 완료했다. 이후 정리한 Gazebo 데모에서는 Unitree B2의 센서 배치를 반영해 계단이 로봇 주변의 고도 지도에 어떻게 나타나는지 확인했다.

## 3D 지도와 로봇 주변 고도 지도

3D 매핑은 3D LiDAR 관측을 모아 주변 구조를 공간 지도로 남기는 작업이다. 프로젝트 일정에서 완료한 범위는 3D Navigation의 매핑 단계였다. 한 번 만든 지도는 로봇의 위치를 추정하고 전역 경로를 계획하는 데 사용할 수 있다. [DDDMR Navigation 기술 정리](/blog/dddmr-navigation/)

Go2용 고도 지도 작업은 로봇 주변을 격자로 나누고 각 셀에 지형 높이를 기록하는 데 초점을 뒀다. 로봇 중심의 2.5D 지도에서는 가까운 계단 단이나 턱을 주행 방향에 맞춰 확인할 수 있다. GPU 기반 Elevation Mapping은 센서 관측을 이런 지역 지도에 누적하는 방법을 제공한다. [Elevation Mapping 논문](https://arxiv.org/abs/2204.12876)

## Gazebo에서 계단이 지도에 잡히는지 확인

계단과 장애물을 둔 Gazebo 환경에 B2의 전·후방 깊이 카메라와 3D LiDAR 좌표 변환(TF)을 반영했다. 센서 점군을 공통 좌표계에 맞추고 로봇 주변을 격자로 나눠, 각 칸의 높이를 고도 지도에 기록했다.

### 계단의 단별 높이

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![Gazebo에서 계단 앞에 배치한 Unitree B2 모델](./gazebo-stair-scene.png)

<figcaption>Gazebo의 계단 환경과 B2 모델.</figcaption>
</figure>

<figure class="post-figure">

![RViz 고도 지도에 높이별 색으로 나타난 계단과 B2 모델](./rviz-stair-elevation.png)

<figcaption>RViz 고도 지도. 계단 높이가 달라지는 곳에서 격자와 색이 함께 바뀐다.</figcaption>
</figure>

</div>

이 장면에서는 가까운 계단의 단을 깊이 카메라 점군이 더 촘촘하게 표현했고, LiDAR는 주변의 더 넓은 영역을 관측했다. 센서 차이는 이 장면의 정성 관찰이다.

### 평면 분할과 경계

고도 지도 위에서 평면을 분할한 뒤 각 평면의 경계를 표시했다. 계단처럼 높이가 여러 번 바뀌는 지형에서는 평평한 영역이 어디까지 이어지는지 보여줘, 발을 놓을 후보를 판단하는 데 쓸 수 있다.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![계단 디딤면과 주변 바닥을 서로 다른 색으로 분할한 RViz 화면](./rviz-stair-plane-segments.png)

<figcaption>평면 분할 결과. 계단 디딤면이 주변 바닥과 다른 영역으로 표시된다.</figcaption>
</figure>

<figure class="post-figure">

![계단과 주변 바닥 평면의 경계선을 띄운 RViz 화면](./rviz-stair-plane-boundaries.png)

<figcaption>같은 환경에서 추출한 평면 경계. 색 선으로 각 평면의 범위를 표시했다.</figcaption>
</figure>

</div>

### 로봇이 이동할 때 지도의 변화

로봇 중심 지도는 로봇의 위치에 맞춰 갱신된다. 로봇이 이동해 계단이 지역 지도 범위를 벗어나면서 계단의 높이 데이터도 단계적으로 사라졌다.

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![B2 앞에 계단 전체가 표시된 로봇 중심 고도 지도](./rviz-stairs-in-local-map.png)

<figcaption>계단 전면에서 단별 높이가 지역 지도에 담긴 모습.</figcaption>
</figure>

<figure class="post-figure">

![B2의 위치가 바뀐 뒤 화면 왼쪽에 계단 일부만 남은 지역 고도 지도](./rviz-local-map-after-motion.png)

<figcaption>로봇이 이동한 뒤 계단 일부가 지도 가장자리에 남은 모습. 두 그림은 각각의 RViz 캡처다.</figcaption>
</figure>

</div>

## 보행 제어에서 해본 실험

보행 제어에서는 공개 Go2 강화학습 예제로 MuJoCo 학습을 실제로 실행했다. 당시 실험에서는 기본 보행이 안정적으로 형성되기 어려웠다. 지형 높이와 다리별 보행 위상을 함께 입력하는 **Phase-Guided Terrain Traversal**(PGTT)도 적용 후보로 조사하고, 로봇 상태와 지형 정보가 관절 제어로 이어지는 구조를 정리했다. [MuJoCo Go2 보행 학습 예제](https://github.com/darshmenon/quadruped-dog-rl), [PGTT 공개 저장소](https://github.com/NtagkasAlex/phase_guided_terrain_traversal)
