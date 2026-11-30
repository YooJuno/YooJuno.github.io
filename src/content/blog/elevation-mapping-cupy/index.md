---
title: "Elevation Mapping CuPy의 GPU 고도 지도 갱신"
slug: "elevation-mapping-cupy"
date: "2026-11-30"
category: "Perception"
tags: [Elevation Mapping, CuPy, CUDA, GridMap, Terrain Perception]
summary: "로봇 중심 2.5D 고도 지도의 GPU 처리 흐름, 셀 갱신, 지형 후처리와 논문 평가 결과."
---


Miki 등은 로봇 주변 지형을 빠르게 갱신해 주행 계획과 보행 제어에서 함께 쓰는 GPU 매핑 구조를 제안했다. 점군이 많아지고 ray casting과 주행 가능성 계산이 겹치면, CPU 기반 매핑에서는 처리 지연이 커질 수 있다. 발을 어디에 놓을지 결정하는 제어기에는 측정 시각에 가까운 지형 정보가 중요하다. [Elevation Mapping 논문](https://arxiv.org/abs/2204.12876)

### 지도 표현과 GPU 처리 흐름

| 지도 표현 | 셀에 담는 정보 | 계단 환경에서의 역할 |
| --- | --- | --- |
| 2D 점유 격자 | 평면의 점유·자유 상태 | 통로와 장애물을 표시한다. |
| 2.5D 고도 지도 | 평면 위치별 높이와 불확실성 | 가까운 계단의 단 높이와 기울기를 비교하고 지형을 갱신한다. 한 위치에 여러 층이 겹치면 높이 하나로 표현해야 한다. |
| 3D 복셀 지도 | 여러 높이의 공간 점유 상태 | 천장 아래 공간과 서로 겹치는 구조를 별도 셀로 표현할 수 있고 관리할 셀이 늘어난다. |

CUDA는 NVIDIA GPU에서 병렬 계산을 실행하는 플랫폼이다. CuPy는 Python에서 NumPy와 비슷한 배열 API로 GPU 데이터를 다루고 사용자 정의 CUDA 커널을 실행할 수 있게 한다. 이 논문은 점별·격자별 연산을 GPU에서 처리하고, 필요한 발행 주기에 맞춰 결과를 CPU로 옮겨 ROS GridMap으로 내보낸다. 지도가 GPU 메모리에 있는 동안 PyTorch의 주행 가능성 필터도 적용할 수 있다. [논문 구현과 처리 흐름](https://arxiv.org/html/2204.12876#S2), [Elevation Mapping CuPy 공개 코드](https://github.com/leggedrobotics/elevation_mapping_cupy)

<figure class="post-figure">

![센서 점군과 자세가 ROS 처리 계층에서 GPU 고도 지도 갱신을 거쳐 GridMap과 평면 분할로 이어지는 구성](./elevation-mapping-architecture.png)

<figcaption>발표 자료의 구현 구성도. ROS 입력과 발행은 CPU가 담당하고, 각 점과 셀에 적용하는 지도 갱신은 CuPy와 CUDA로 처리한다.</figcaption>
</figure>

처리 순서는 **센서 점군과 자세 입력, 지도 좌표계로 변환, 높이 드리프트 보정, 셀 높이와 가시성 갱신, 겹침 제거와 후처리, ROS 지도 발행**으로 이어진다.

### 셀 높이를 갱신하는 일곱 가지 처리

| 처리 | 동작 |
| --- | --- |
| **Height cell update** | 관측 높이와 기존 높이를 각각의 분산을 기준으로 가중 결합한다. 먼 관측에는 더 큰 측정 불확실성을 부여한다. 반복 관측이 쌓이면 셀 높이의 추정 분산이 줄어든다. |
| **Exclusion area** | 센서와 로봇의 기하 조건에 따라 높은 점 일부를 제외한다. 천장이나 돌출 구조가 지면의 장애물 높이로 누적되는 상황을 줄인다. |
| **Height drift compensation** | 평탄하거나 통과 가능한 영역에서 최신 관측과 기존 지도의 높이 차이를 구해 수직 오차를 보정한다. 발 미끄러짐으로 같은 바닥이 두 높이로 누적되는 경우에 유용하다. 보정 범위는 수직 방향의 오차다. |
| **Visibility cleanup과 ray casting** | 센서에서 관측점까지 광선이 지나간 공간에서, 최신 가시성과 맞지 않는 이전 높이를 지운다. 갱신 시각과 표면 법선 조건으로 불안정한 삭제를 줄인다. |
| **Height upper bound** | 광선이 통과한 미관측 셀에 지면 높이의 상한을 기록한다. 상한의 기울기는 가려진 빈칸과 큰 낙차를 구분하는 단서가 된다. |
| **Overlap clearance** | 로봇 근처에서 현재 로봇 높이와 크게 차이 나는 셀을 지운다. 계단을 지나면서 이전 층의 높이가 겹쳐 남는 현상을 줄인다. |
| **주행 가능성 필터** | PyTorch CNN이 주변 고도 형상으로부터 주행 가능성 값을 계산한다. 결과는 경로 탐색에 쓸 수 있고, 실제 통과 가능 여부는 로봇 구조와 제어 능력에 따라 달라진다. |

### 보행에 쓰는 지도 후처리

- **최솟값 필터와 Inpainting**으로 가림 때문에 생긴 작은 빈칸을 주변 유효 높이로 보완한다. 큰 미관측 영역이나 지도 경계까지 이어지는 영역은 미관측으로 관리한다.
- **평활화**로 높이의 작은 요동을 줄여 기울기와 표면 법선 계산을 안정화한다. 발표 자료에서는 최솟값 레이어에 3×3 평균 필터를 두 번 적용해 평활 레이어를 만드는 구성을 다뤘다.
- **평면 분할**로 이어진 평면 영역을 구하고 외곽선과 내부 구멍을 다각형으로 추출한다. 이 다각형은 보행 최적화에서 발을 놓을 수 있는 범위를 정하는 데 쓰인다. [논문 후처리 설명](https://arxiv.org/html/2204.12876#S2.SS9)

### 논문 측정 결과

발표 자료에서 비교한 논문 사례에서는 높이 보정으로 새 관측과 기존 지도 사이의 단차가 줄었다. 가시성 정리로 이전 관측에서 남은 벽 형태가 사라졌고, 높은 점 제외로 돌출물 아래 통과 가능한 공간이 보존됐다.

논문 저자는 Jetson Xavier에 약 4.3만 개 점을 입력했을 때 처리 파이프라인의 합계 시간을 **6.857ms**로 보고했다. 가장 오래 걸린 항목은 주행 가능성 필터로 **4.102ms**였다. 센서 입력을 받아 지도를 갱신하는 빈도는 입력 구성에 따라 달라졌다.

| 논문 실험의 센서 입력 | 지도 갱신 빈도 |
| --- | ---: |
| 다운샘플링한 RealSense 점군 | 49.4Hz |
| RealSense 원본 점군 | 16.1Hz |
| RoboSense Bpearl LiDAR | 19.99Hz |

저자들은 ANYmal을 사용한 주행·보행 시험과 DARPA Subterranean Challenge의 지역 경로 계획에도 이 지도를 적용했다. 이 수치는 논문 저자의 하드웨어 측정이며 아래 Gazebo 데모는 계단 지도와 평면 출력의 정성 검증을 다룬다. [논문 실험 및 결과](https://arxiv.org/html/2204.12876#S3)

## Gazebo 계단 데모와 연결

계단 실험에서는 Unitree B2의 전·후방 깊이 카메라와 3D LiDAR 좌표 변환을 Gazebo에 반영했다. RViz에서 계단의 단별 높이와 디딤면을 확인하고, 별도로 평면 분할과 경계 레이어를 비교했다. 로봇이 이동하면서 계단의 일부가 지역 지도의 가장자리로 밀려나는 과정도 확인했다. [원본 실험 캡처와 개발 기록](/blog/quadruped-elevation-mapping/#gazebo에서-계단이-지도에-잡히는지-확인)

<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem">

<figure class="post-figure">

![센서 좌표 변환을 반영한 Gazebo 점군을 RViz에 띄운 화면](./gazebo-sensor-point-cloud.png)

<figcaption>센서 좌표 변환을 적용한 점군 시각화. 로봇과 주변 지형을 기준 좌표에서 함께 확인했다.</figcaption>
</figure>

<figure class="post-figure">

![로봇의 주변 계단과 장애물이 색이 있는 높이 격자로 나타난 화면](./gazebo-robot-centric-grid.png)

<figcaption>점군으로 갱신한 로봇 중심 고도 격자. 계단과 주변 장애물의 높이 구조가 드러난다.</figcaption>
</figure>

</div>
