---
title: "4족 로봇의 3D 지도와 계단 고도 지도 검증"
slug: "quadruped-elevation-mapping"
date: "2026-11-30"
category: "Perception"
tags: [3D SLAM, Elevation Mapping, Gazebo, Go2, Unitree B2]
summary: "3D 매핑과 Go2 고도 지도 작업, 그리고 B2 센서 배치를 반영한 Gazebo 계단 지형 검증을 정리한다."
---

4족 로봇이 계단에 접근하려면 건물 안에서 자기 위치를 파악하고, 주변 지형의 높낮이를 알아야 한다. 3D Navigation 프로젝트에서 **환경의 3D 매핑**과 **Go2용 Elevation Mapping**을 완료했다. 이후 정리한 Gazebo 데모에서는 Unitree B2의 센서 배치를 반영해 계단이 로봇 주변의 고도 지도에 어떻게 나타나는지 확인했다.

## 3D 지도와 로봇 주변 고도 지도

3D 매핑은 3D LiDAR 관측을 모아 주변 구조를 공간 지도로 남기는 작업이다. 프로젝트 일정에서 완료한 범위는 3D Navigation의 매핑 단계였다. 한 번 만든 지도는 로봇의 위치를 추정하고 전역 경로를 계획하는 데 사용할 수 있다. [DDDMR Navigation 기술 정리](/blog/dddmr-navigation/)

Go2용 고도 지도 작업은 로봇 주변을 격자로 나누고 각 셀에 지형 높이를 기록하는 데 초점을 뒀다. 로봇 중심의 2.5D 지도에서는 가까운 계단 단이나 턱을 주행 방향에 맞춰 확인할 수 있다. GPU 기반 Elevation Mapping은 센서 관측을 이런 지역 지도에 누적하는 방법을 제공한다. [Elevation Mapping 논문](https://arxiv.org/abs/2204.12876)

## Gazebo에서 계단이 지도에 잡히는지 확인

계단과 장애물을 둔 Gazebo 환경에 B2의 전·후방 깊이 카메라와 3D LiDAR 좌표 변환(TF)을 반영했다. 센서 점군을 로봇 기준으로 맞춘 뒤 로봇 중심 고도 지도를 생성했다.

| 확인한 항목 | 관찰 결과 |
| --- | --- |
| 계단 입력과 높이 변화 | 계단의 단별 높이 차이가 고도 지도에 나타났다. |
| 평면 분할 | 계단 주변 평면을 나눈 결과와 각 평면의 경계 출력을 확인했다. |
| 센서별 관측 | 이 장면에서는 가까운 계단 형상을 깊이 카메라 점군이 더 촘촘하게 표현했다. LiDAR는 더 넓은 영역을 관측했다. |
| 이동하는 지역 지도 | 계단이 로봇 중심 지도의 범위를 벗어나면 관련 높이 정보가 점차 사라졌다. |

센서별 차이는 이 시뮬레이션 장면에서 관찰한 정성적 결과다. 계단 형상이 고도 지도에 잡혀야 다음 단계에서 발을 놓을 위치나 지나갈 수 있는 영역을 판단할 수 있다.

## 보행 제어에서 해본 실험

보행 제어에서는 공개 Go2 강화학습 예제로 MuJoCo 학습을 실제로 실행했다. 당시 실험에서는 기본 보행이 안정적으로 형성되기 어려웠다. 지형 높이와 다리별 보행 위상을 함께 입력하는 **Phase-Guided Terrain Traversal(PGTT)**도 적용 후보로 조사하고, 로봇 상태와 지형 정보가 관절 제어로 이어지는 구조를 정리했다. [MuJoCo Go2 보행 학습 예제](https://github.com/darshmenon/quadruped-dog-rl), [PGTT 공개 저장소](https://github.com/NtagkasAlex/phase_guided_terrain_traversal)
