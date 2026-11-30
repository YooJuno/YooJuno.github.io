---
title: "Phase-Guided Terrain Traversal과 Go2의 지형 적응 보행"
slug: "phase-guided-terrain-traversal"
date: "2026-11-30"
category: "Control"
tags: [PGTT, Go2, PPO, Elevation Mapping, MuJoCo]
summary: "로봇 중심 높이 지도와 다리별 보행 위상을 함께 사용하는 Go2 강화학습 정책의 입력, 학습과 배포 구조."
---

**Phase-Guided Terrain Traversal**(PGTT)은 4족 로봇의 관절 제어에 주변 지형의 높이와 각 다리의 보행 위상을 함께 사용하는 강화학습 방식이다. 계단 앞에 같은 높이 차이가 있어도, 발이 지면을 딛고 있는 순간과 발을 들어 옮기는 순간에 필요한 움직임은 다르다. 높이 지도는 앞에 무엇이 있는지 알려주고, 보행 위상은 어느 다리가 한 걸음의 어느 구간에 있는지 알려준다. [PGTT 공개 구현](https://github.com/NtagkasAlex/phase_guided_terrain_traversal)

## 점군에서 관절 동작까지

| 단계 | 처리 |
| --- | --- |
| **위치 추정** | 공개 Go2 실물 구성은 Unitree L1 LiDAR와 IMU 데이터를 Point-LIO에 넣어 로봇 오도메트리를 구한다. |
| **지형 인식** | Elevation Mapping으로 로봇 주변의 높이 지도를 갱신하고, 정책 입력에 필요한 표본을 뽑는다. |
| **정책 추론** | 로봇 상태와 속도 명령, 지형 높이, 다리별 위상을 읽어 관절 동작을 계산한다. |
| **관절 제어** | 정책의 12개 출력을 Go2의 관절 목표에 반영한다. 공개 실물 코드는 Unitree SDK를 사용한다. |

지도 좌표와 정책이 사용하는 표본 좌표가 일치해야 실제 계단 높이가 발 앞의 올바른 위치에 들어간다. 이 과정은 지도 중심, 해상도, 샘플 순서와 갱신 지연에 영향을 받는다. [공개 구현의 실물 구성](https://github.com/NtagkasAlex/phase_guided_terrain_traversal#real-world-experiment), [고도 지도 처리 방식](/blog/elevation-mapping-cupy/)

## 정책이 읽고 쓰는 값

| 입력군 | 발표에서 정리한 Go2 구성 |
| --- | --- |
| 몸체 상태 | 몸체 각속도와 몸체 좌표계에서 본 중력 방향 |
| 관절 상태 | 12개 관절의 위치와 속도, 직전 정책 출력 |
| 보행 타이밍 | 4개 다리의 위상을 sin·cos로 표현한 8개 값, 현재 보행 주파수 |
| 지형 | 로봇 근처의 11×9 높이 표본 99개 |
| 목표 | 전후·좌우 선속도와 회전 속도 명령 |

출력은 **기본 관절 자세를 기준으로 한 12개 정규화 동작 값**이다. 입력의 높이 표본은 로봇별 설정과 체크포인트에 따라 달라질 수 있다. 새 센서나 로봇에 적용할 때는 사용할 정책의 표본 배열과 관절 순서를 먼저 맞춰야 한다. [로봇별 설정과 정책 코드](https://github.com/NtagkasAlex/phase_guided_terrain_traversal/tree/main/go2)

## MuJoCo 학습

공개 구현은 MuJoCo MJX에서 지형을 생성하고 PPO로 정책을 학습한다. Actor는 각 스텝의 관절 동작을 내고, Critic은 그 상태에서 얻을 미래 보상을 추정한다. 속도 추종과 자세, 접촉 타이밍, 발을 드는 동작을 함께 학습해 계단의 높낮이에 맞춰 다리를 움직이도록 유도한다.

발표에서는 낮은 턱과 간단한 지형에서 시작해 더 높은 계단과 불규칙 지형으로 난이도를 올리는 커리큘럼, 질량·마찰·센서 오차 등을 변화시키는 도메인 무작위화를 검토했다. 공개 체크포인트의 난이도는 학습 지형에 관한 정보다. 실물 적용에서는 계단 단의 높이와 깊이, 지도 가림, 단별 접촉을 따로 기록해 성능을 평가해야 한다. [공개 학습과 체크포인트 안내](https://github.com/NtagkasAlex/phase_guided_terrain_traversal#training)

## 적용 범위와 검증 항목

공개 저장소는 MuJoCo의 Go2와 ANYmal 환경을 제공하고 Go2 실물 배포 경로를 보여준다. 다른 기체로 옮길 때는 무게와 관성, 다리 길이, 관절 순서와 범위, PD 게인, 센서 배치가 달라진다. 그 기체의 모델과 제어 설정을 학습에 반영한 뒤 실물에서 검증하는 과정이 필요하다. [공개 구현의 로봇 추가 안내](https://github.com/NtagkasAlex/phase_guided_terrain_traversal)

3D Navigation 프로젝트에서는 PGTT를 고도 지도 기반 보행 제어 후보로 조사했다. 적용 검증에서는 고도 지도의 높이와 방향이 실제 계단과 일치하는지 확인하고, 이어서 정책의 발 들기, 착지 위치와 전신 균형을 확인하는 순서로 접근할 수 있다. 프로젝트에서 완료한 매핑과 Gazebo 검증은 개요 글에 담았다. [3D Navigation 프로젝트와 계단 실험](/blog/quadruped-elevation-mapping/)

관련 제어 방식인 DTC는 모델 기반 계획기가 계산한 발 디딤 위치를 학습 정책이 추종한다. [Deep Tracking Control](/blog/deep-tracking-control/)
