---
title: "4족 로봇의 3D Navigation, Elevation Mapping과 DTC"
slug: "quadruped-elevation-mapping"
date: "2026-11-30"
category: "Perception"
tags: [3D SLAM, Elevation Mapping, DTC, Gazebo, Go2, Unitree B2]
summary: "4족 로봇의 층간 자율주행 제안, GPU 고도 매핑 논문, B2 계단 시뮬레이션과 보행 제어 실험."
---

4족 로봇의 층간 자율주행을 위해 **3D LiDAR SLAM으로 위치를 추정하고, Elevation Mapping으로 발밑 지형을 인식하며, Deep Tracking Control(DTC)로 보행을 제어하는 구조**를 제안했다. 프로젝트에서 3D 매핑과 Go2용 고도 지도 작업을 완료했다. B2 센서 배치를 반영한 Gazebo 실험에서는 계단 높이와 평면 경계 출력을 확인했다.

<figure class="post-figure">

![추가 센서 마스트가 없는 기본형 Unitree B2가 계단 앞에 있는 설명용 그림](./b2-base-stair-illustration.jpg)

<figcaption>기본형 B2 외형을 보여주는 AI 편집 이미지. 실제 센서 배치와 결과는 아래 Gazebo·RViz 실험 캡처에 담았다.</figcaption>
</figure>

- [3D Navigation 제안](#3d-navigation-제안)
- [Elevation Mapping CuPy 논문](#elevation-mapping-cupy-논문)
- [Gazebo 계단 실험](#gazebo에서-계단이-지도에-잡히는지-확인)
- [DTC와 Go2 보행 실험](#dtc와-go2-보행-실험)
- [개발 일정과 향후 확장](#개발-일정과-향후-확장)

## 3D Navigation 제안

### 실내 2D 자율주행과 계단

실내 자율주행 로봇은 순찰, 서빙, 청소, 구호에 활용할 수 있다. 평면 이동이 주인 환경에서는 2D LiDAR로 점유 지도를 만들고, 이동 가능한 칸을 연결해 경로를 생성·추종하는 방식이 비교적 가볍다. 층을 옮기면 해당 층의 2D 지도를 다시 선택해야 하고, 지도에는 계단 단과 턱의 높이, 발판의 넓이, 낙차가 직접 표현되지 않는다.

4족 로봇은 다리를 들어 턱을 넘을 수 있다. 계단과 험지에서 이를 안정적으로 반복하려면 발을 들 높이와 디딜 위치를 주변 지형에 맞춰 정할 수 있어야 한다. 제안서에서는 건물 전체의 위치 추정과 경로 계획을 맡는 전역 지도, 발밑 판단에 쓰는 지역 고도 지도, 발 디딤과 전신 균형을 다루는 보행 제어를 연결했다.

### 소프트웨어와 하드웨어 구성

| 역할 | 제안 구성 | 쓰임 |
| --- | --- | --- |
| 전역 매핑과 위치 추정 | 3D LiDAR SLAM | 층과 복도, 계단을 3D로 지도화한다. 다층 환경에서 로봇이 어느 층의 어느 지점에 있는지 추정한다. FAST-LIO와 RKO-LIO를 기술 후보로 검토했다. |
| 지역 지형 인식 | Elevation Mapping CuPy | 로봇 주변의 높이, 경사, 계단 단과 미관측 영역을 지역 격자로 관리한다. |
| 층간 경로와 보행 | 위상 지도, 발 디딤 계획, DTC | 층과 연결 지점으로 전역 경로를 구성한다. 가까운 계단에서는 고도 지도로 발 디딤 후보를 판단하고, 추종 제어로 접촉과 균형을 유지하는 구상이다. |
| 로봇과 연산 장치 | Unitree Go2, Jetson Orin NX 또는 AGX | Go2를 플랫폼 후보로 두고 GPU 연산 장치에서 매핑과 정책 추론을 수행하는 구성을 검토했다. |
| 센서 | Hesai XT16 또는 Livox Mid-360, RealSense D435 | 3D LiDAR로 주변 구조를 관측하고, 깊이 카메라로 가까운 계단과 턱의 형상을 조밀하게 관측하는 구성이다. |

프로젝트에서 완료한 3D Navigation 범위는 매핑 단계였다. Go2 고도 지도 작업을 이어갔고, 계단 지형 표현과 평면 분할은 B2 센서 배치를 반영한 Gazebo에서 확인했다. [DDDMR Navigation 기술 정리](/blog/dddmr-navigation/)

## Elevation Mapping CuPy 논문

고도 지도는 로봇 주변의 평면 위치마다 지면 높이와 불확실성을 저장한다. Elevation Mapping CuPy는 점군 변환과 셀 갱신을 GPU로 병렬화하고, 광선 추적으로 오래된 장애물을 지우거나 미관측 지형의 높이 상한을 기록한다. 후처리에서 평면과 경계를 추출하면 계단의 디딤면을 표현할 수 있다. [GPU 처리 흐름과 논문 결과](/blog/elevation-mapping-cupy/)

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

## DTC와 Go2 보행 실험

### Deep Tracking Control

DTC는 모델 기반 계획과 강화학습 기반 추종을 결합한 보행 제어 구조다. 모델 기반 최적화기는 지형과 발 디딤 제약을 반영해 기준 움직임과 발 위치를 계산한다. 시뮬레이션에서 학습한 신경망 정책은 그 발 위치를 추종한다. 논문은 발판이 드문 환경의 위치 정확도와, 미끄럽거나 변형되는 지면에서의 강건성을 평가했다. 제안서에서는 이 구조를 고도 지도와 결합해 발 디딤 정확도와 전신 균형을 함께 다루는 제어 후보로 검토했다. [DTC의 계획·추종 구조와 논문 검증](/blog/deep-tracking-control/)

### 실행한 학습과 추가 검토

- Isaac Sim과 Isaac Lab을 설치해 공개 예제로 보행 및 험지 학습을 시도했다. 당시 GPU 환경에서는 학습을 지속하기 어려웠다.
- MuJoCo의 공개 Go2 예제로 보행 학습을 실행했다. 약 6시간 이상 학습한 실험에서 기본 보행이 안정적으로 형성되기 어려웠다. [MuJoCo Go2 보행 학습 예제](https://github.com/darshmenon/quadruped-dog-rl)
- **Phase-Guided Terrain Traversal**(PGTT)을 추가 후보로 조사했다. 공개 구현은 주변 지형의 heightmap, 로봇 상태, 각 다리의 보행 위상을 정책에 입력해 관절 동작을 결정한다. [PGTT의 지형 입력과 보행 위상](/blog/phase-guided-terrain-traversal/)

## 개발 일정과 향후 확장

제안서에서 잡은 개발 순서는 다음과 같다.

1. 3D SLAM, 다족 보행, 고도 매핑 논문을 조사하고 시스템 구조를 설계한다.
2. LiDAR로 3D 지도를 만들고 위치 추정 성능을 검증한다. 층과 계단 연결 지점을 위상 지도에 표현한다.
3. 깊이 센서로 주변의 2.5D 고도 지도를 만들고 계단·단차에서 발을 디딜 위치를 계산한다.
4. DTC 기반 지형 대응 보행과 층간 이동을 실험하고 성능을 평가한다.

개발 기록에서 완료한 항목은 3D 매핑과 Go2 고도 지도 작업이었다. 층간 자율주행과 시스템 통합은 제안서의 후속 검증 단계다. 향후 확장으로 Isaac Sim에서 학습한 정책을 실물에 옮기는 Sim-to-Real과, 실제 로봇의 위치와 움직임을 3D 환경에 표시하는 디지털 트윈 연동을 제안했다.
