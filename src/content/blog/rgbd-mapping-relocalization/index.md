---
title: "카메라 SLAM과 Nav2 주행"
slug: "rgbd-mapping-relocalization"
date: "2026-11-29"
updated: "2026-11-30"
category: "Perception"
tags:
  - RGB-D
  - Visual Odometry
  - SLAM
  - Loop Closure
  - Localization
  - ROS2
summary: "KITTI 1.23km 도로의 루프 클로징, 2D 점유지도 생성, 같은 지도에서 AMCL·Nav2 폐루프 주행까지 검증했다."
---

- **구현** · OpenCV ORB, PnP-RANSAC, SciPy 포즈 그래프를 사용한 카메라 SLAM.
- **KITTI** · 실제 도로 1.23km와 695m에서 루프 엣지 23개와 3개를 검증하고 50cm 점유지도를 생성.
- **AMCL·Nav2** · KITTI 07 지도에서 가상 라이다로 위치를 추정하며 49.49m를 폐루프 주행.
- **Málaga** · 약 270m 도로에서 후보 인덱스를 바꿔 자세 반환 **21/52 → 52/52**, 질의 지연 중앙값 **112 → 19ms**.
- **코드·설치·결과 파일** · [RGB-D Map Lab 메인 README](https://github.com/YooJuno/rgbd-map-lab)

## 카메라에서 저장 지도까지

| 단계 | 처리 | 출력 |
| --- | --- | --- |
| 입력 | RGB와 정합 깊이를 20ms 이내에서 짝짓기. 정합 스테레오는 StereoSGBM으로 시차를 구하고 미터 단위 깊이로 환산. | 보정된 카메라 영상, 등록 깊이 |
| 시각 오도메트리 | 이전 영상의 ORB 점을 깊이로 3D 역투영. 현재 영상의 2D 대응점과 PnP-RANSAC으로 상대 자세 추정. | 프레임별 카메라 자세 |
| 포즈 그래프 | 거리·회전·시간 간격으로 고른 키프레임을 인접 엣지 및 검증된 재방문 엣지로 연결. | 보정 궤적, 루프 검증 기록 |
| 맵핑 | 보정된 자세로 깊이 점군을 누적. 바닥과 높이 구간을 이용해 2D 격자에 관측을 기록. | 3D 점군, 2D 점유지도 |
| 저장 지도 재위치추정 | 질의 영상의 전체 ORB 히스토그램으로 후보를 찾고, 지도에 저장된 3D 랜드마크로 자세를 검증. | 질의별 6자유도 자세 또는 실패 |

- **오도메트리 검증** · 인라이어 수·분포·재투영 오차와 가용 깊이의 일관성을 검사. 연속 프레임 매칭에 실패하면 최근 키프레임과 양방향 광류를 다시 확인.
- **좌표계** · 첫 RGB 카메라의 optical frame을 지도 원점으로 사용. X는 오른쪽, Y는 아래, Z는 앞.
- **출력 확인** · `odometry-raw.txt`와 `odometry.txt`는 보정 전후 궤적. `feature_map.npz`는 키프레임·랜드마크·검색 인덱스. `loop-closures.json`은 재방문 시각 쌍과 제약 잔차.

## KITTI · 긴 도로에서 루프 클로징

### 입력과 검증 기준

- **입력** · 카를스루에 차량의 정합 흑백 스테레오. 두 시퀀스 모두 약 114초, 각 1,101쌍. 카메라 간격 0.537m, 사용 깊이 3.5–60m. [KITTI Odometry](https://www.cvlibs.net/datasets/kitti/eval_odometry.php)
- **키프레임** · 마지막 키프레임에서 3m 이동, 9° 회전, 0.9초 경과 중 하나를 충족하면 추가.
- **후보 검색** · 이전 키프레임 중 20초 이상 떨어지고 추정 누적 이동거리가 60m 이상인 곳에서 전체 이미지 ORB 유사도 상위 8개를 검사. 두 키프레임의 현재 지도 좌표가 멀리 벌어진 경우도 후보에 포함.
- **양방향 자세 검증** · 3D 랜드마크와 반대쪽 영상으로 두 방향의 PnP를 각각 계산. 방향당 인라이어 48개 이상, 비율 40% 이상, 재투영 오차 중앙값 1.6px 이하, 인라이어 볼록 껍질 면적은 영상의 5.5% 이상.
- **루프 채택** · 영상으로 추정한 상대 위치가 10m, 상대 회전이 30° 이내이고, 두 방향의 변환을 합성한 위치·회전 잔차가 각각 0.7m·3° 이내일 때 채택. 채택 후 다음 1초 동안 루프 추가를 건너뜀.

### 첫 실행과 그래프 초기화

- **첫 실행** · KITTI 06에서 재방문 엣지 23개를 찾았지만 원시 오도메트리에서 시작한 최적화는 함수 평가 상한 70회에 도달. 루프 위치 잔차 중앙값은 **11.06m → 11.31m**였고, 전체 궤적 위치 오차도 약 7.94m에 머묾.
- **회전 초기화** · 첫 자세를 고정한 뒤 그래프 전체의 상대 회전 제약을 희소 선형계로 풀고, 특이값 분해로 결과를 회전행렬 공간에 투영.
- **이동 초기화** · 초기화한 회전으로 상대 이동을 지도 좌표에 옮겨 희소 선형계로 위치를 계산.
- **최종 보정** · 초기화한 전체 궤적을 시작점으로 회전과 위치를 함께 최적화. 포즈 그래프에는 강건 손실 `soft_l1`을 적용. [그래프 구현](https://github.com/YooJuno/rgbd-map-lab/blob/eec411f54bee0e9c9e3020df43818fab5949460d/src/rgbd_map_lab/pose_graph.py)

### 같은 입력에서 루프 켜기·끄기

| 기록 | 기준 주행 거리 | 추적 프레임 | 루프 엣지 | 재방문 시간차 중앙값 | 원시 RMSE | 인접 엣지만 | 루프 포함 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| KITTI 06 | 1.23km | 1,101/1,101 | 23 | 86.0초 | 7.95m | 2.40m | **2.11m** |
| KITTI 07 | 695m | 1,101/1,101 | 3 | 110.2초 | 9.23m | 11.01m | **3.04m** |

- **비교 조건** · 두 실행의 원시 오도메트리 파일이 동일함을 확인. 두 실행 모두 같은 초기화·최적화를 거치고 전역 재방문 엣지 사용 여부만 바꿈.
- **위치 RMSE** · 각 추정 궤적을 KITTI 기준에 3D 강체 정렬한 뒤 모든 프레임의 위치 오차를 집계. 스케일 고정. KITTI 기준 자세는 사후 평가에서 사용.
- **루프 잔차** · 그래프가 영상에서 검증한 두 키프레임의 상대 자세를 얼마나 만족하는지 측정. 06은 원시 11.06m → 보정 2.4mm, 07은 25.49m → 2.3mm. 절대 위치 오차는 표의 RMSE로 확인.
- **엣지 수** · 검증을 통과한 키프레임 쌍 수. 같은 재방문 구간에서 여러 쌍이 검증됨. [06 검증 기록](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/kitti06) · [07 검증 기록](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/kitti07)

![KITTI 07 루프 적용 전후 궤적, 2D 점유지도와 루프 잔차 그래프](./kitti07-loop-closure.png)

- **그림 읽기** · 갈색은 인접 엣지만, 청록색은 루프 포함, 파선은 KITTI 기준 궤적. 오른쪽 보라색 점은 검증된 재방문 위치. 아래 그래프는 원시·보정 궤적의 루프 잔차.

![KITTI 07의 첫 통과와 약 110초 뒤 재방문 카메라 영상, 궤적 보정 비교](./kitti07-loop-closure.gif)

- **재방문 예시** · 07의 0.935초와 111.107초. 양방향 인라이어 수 중 작은 값은 226개. 영상으로 추정한 두 카메라 위치 간격은 2.39m, KITTI 기준은 2.36m. [07 루프 쌍 JSON](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/results/kitti07/loop-closures.json)
- **긴 직선도로 사례** · 06의 **23개** 재방문 엣지와 1.23km 궤적. [06 보정 그림](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/media/kitti06-loop-closure.png) · [06 재방문 GIF](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/media/kitti06-loop-closure.gif)

### 2D 지도로 내보내기

- **좌표와 증거** · 첫 키프레임의 바닥으로 2D 좌표계를 설정. 각 키프레임에서도 바닥을 추정해 경사면에 대응. 카메라 주변 24m 이내에서 바닥을 향한 광선은 빈 공간 증거, 바닥에서 0.35–2.2m인 점은 장애물 후보. 두 키프레임 이상에서 반복 관측한 셀에 점유 증거를 쌓음.
- **파일** · 06은 **1,017×100셀**, 07은 **500×487셀**, 해상도는 0.5m/셀. 흰색은 빈 공간, 짙은 색은 점유, 회색은 미관측. PGM과 YAML은 같은 디렉터리에 둠. [06 지도 파일](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/kitti06) · [07 지도 파일](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/kitti07)
- **재현** · README 순서대로 시퀀스 추출 → 스테레오 깊이 변환 → `--loop-mode off`와 `global`로 실행 → `render_kitti_loops.py`로 비교 그림·GIF 생성. [전체 실행 명령](https://github.com/YooJuno/rgbd-map-lab#kitti-장거리-도로와-루프-클로징)

## KITTI 지도에서 AMCL·Nav2 주행

### 라이다 스캔 점

- **빨간 점** · 가상 라이다 `/scan`에서 장애물에 닿은 거리 측정의 끝점. 옅은 빨간 선은 스캔 방향. [ROS 2 LaserScan 메시지](https://github.com/ros2/common_interfaces/blob/rolling/sensor_msgs/msg/LaserScan.msg)
- **파란 화살표** · AMCL이 추정한 로봇 위치와 방향. 이 자세로 녹화한 스캔을 지도에 놓고 로봇 주변 20m × 20m를 확대.

![가상 라이다 LaserScan이 장애물에 닿은 위치를 큰 빨간 점으로 표시한 주행 GIF](./kitti07-laser-scan.gif)

[전체 LaserScan MP4](/content/videos/blog/rgbd-mapping-relocalization/kitti07-laser-scan.mp4)

### AMCL 추정점과 입자

- **지도 위 빨간 점들** · 주행 중 수신한 `/amcl_pose`를 약 1초 간격으로 표시. 가장 큰 점은 현재 추정 위치.
- **확대창의 빨간 점들** · AMCL이 실시간 발행한 `/particle_cloud`의 입자. 수신 메시지 409개에서 메시지당 최대 120개를 골라 표시. 가로·세로 0은 현재 추정 위치. [Nav2 ParticleCloud 메시지](https://api.nav2.org/msgs/jazzy/particlecloud.html)

![KITTI 07 주행의 빨간 AMCL 추정점들과 오른쪽 확대창에 표시한 실시간 입자 분포](./kitti07-amcl-nav2.gif)

- **환경** · ROS 2 Jazzy, Nav2 1.3.14. KITTI 07의 50cm 점유지도를 MapServer로 로드. 차동구동 모델이 벽시계 시간으로 동작.
- **센서 입력** · 같은 지도의 점유 셀에 360° 가상 라이다를 쏴 약 10Hz로 `/scan`을 발행. 휠 `/odom`에는 전진 속도와 회전 바이어스를 주입. 시작 자세 힌트에도 약 0.63m·6°의 오차를 적용.
- **위치 추정** · AMCL이 휠 오도메트리로 입자를 이동시키고, 레이저 끝점과 지도 장애물 사이 거리로 가중치 갱신. AMCL은 `map → odom`, 시뮬레이터는 `odom → base_link`와 `base_link → laser`를 제공. [Nav2 AMCL](https://docs.nav2.org/jazzy/configuration_and_development/configuration_guide/others/configuring_amcl/)
- **계획·제어** · NavFn A*가 미관측 공간을 피해서 경로를 생성. Regulated Pure Pursuit가 보정된 자세를 사용해 `/cmd_vel`을 출력. 시뮬레이터는 그 명령으로 움직여 다음 라이다 관측을 생성. [NavFn](https://docs.nav2.org/jazzy/configuration_and_development/configuration_guide/planners_plugins/configuring_navfn/) · [Regulated Pure Pursuit](https://docs.nav2.org/jazzy/configuration_and_development/configuration_guide/controller_plugins/configuring_regulated_pp/)

| 측정 항목 | 결과 |
| --- | ---: |
| 실제 동작한 시뮬레이션 이동거리 | **49.49m** |
| 목표 제출부터 종료까지 | **44.73초** |
| Nav2 액션 결과 | 성공 |
| 최종 위치와 목표 사이 거리 | 0.74m |
| AMCL 위치 RMSE | **0.29m** |
| 바이어스를 넣은 휠 오도메트리 위치 RMSE | 5.06m |
| 금지 셀로 인한 이동 차단 | 0회 |

- **측정** · 목표를 제출한 뒤 기록 시점마다 최신 AMCL 자세와 시뮬레이터 기준 자세를 비교. Nav2는 AMCL 추정 자세를 바탕으로 도착을 판정. 표의 0.74m는 기준 자세와 목표 사이 거리.
- **반복 실행** · 같은 설정으로 한 번 더 목표에 도착. AMCL 위치 RMSE 0.33m, 최종 목표 위치 오차 0.80m. [실행 결과 JSON](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/results/kitti07/amcl-nav2-repeat-metrics.json)
- **경로** · 보라색은 Nav2 계획 경로, 청록색은 시뮬레이션 기준 경로, 주황색은 휠 오도메트리. [주행 MP4](/content/videos/blog/rgbd-mapping-relocalization/kitti07-amcl-nav2.mp4?v=amcl-particles)
- **평가 범위** · 가상 라이다와 AMCL이 같은 점유지도를 사용. 이 결과는 해당 시뮬레이션 구간의 성능이며 실제 차량·센서와 다른 도로 구간은 별도 검증 대상. [Docker 실행·영상 생성 명령](https://github.com/YooJuno/rgbd-map-lab#kitti-07-저장-지도에서-amcl과-nav2-주행)

## Málaga · 2D 점유지도와 저장 지도 재위치추정

- **맵핑** · 말라가 회전교차로와 접근 도로 약 270m. 10Hz로 뽑은 412프레임 모두 추적, 25cm 점유지도 생성. 이 구간의 검증 루프 엣지는 0개. [Málaga Urban Dataset](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/)
- **후보 인덱스** · 깊이가 있는 ORB 점으로만 검색하면 유효 깊이가 드문 도로에서 가까운 후보가 밀림. 키프레임 전체 이미지의 ORB 히스토그램을 사용해 순위를 개선. 자세 검증에는 저장된 3D 랜드마크를 사용.
- **결과** · 지도 생성에서 제외한 도로 프레임 **21/52 → 52/52장**, 지연 중앙값 **112 → 19ms**. 두 번째 묶음 **21/51 → 51/51장**. 첫 묶음은 질의 깊이를 꺼도 52/52장에 자세를 반환. [프레임별 결과](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/malaga03/retrieval)
- **평가 범위** · 지도와 질의는 같은 주행에서 뽑은 서로 다른 영상. 검색에는 GPS, 질의 시각, 이전 자세를 사용하지 않음. 사후에 보간한 맵핑 오도메트리와 비교한 위치 차이 중앙값은 3.4cm와 4.4cm. 다른 날짜 주행의 재위치추정은 추가 검증 대상.

![말라가 실제 도로 영상과 2D 점유지도에서의 카메라 경로](./road-occupancy.gif)

![말라가 점유지도에서 기존 ORB 검색과 이미지 전체 ORB 검색의 자세 반환 위치](./road-relocalization.png)

## 실내·다방향 카메라 실험

| 기록 | 맵핑 추적 | 맵핑 APE RMSE 전 → 후 | 자세 반환 | 10cm·10° 이내 |
| --- | ---: | ---: | ---: | ---: |
| TUM Desk · Kinect | 143/143 | 5.54 → 3.00cm | 47/48 | 47/48 |
| TUM Long Office · Asus Xtion | 510/510 | 19.85 → 9.59cm | 75/75 | 0/75 |
| TartanAir Night · 전방 | 18/83 | 1.82 → 2.68cm | 11/17 | 11/17 |
| TartanAir Night · 우측 | 18/83 | 1.04 → 0.72cm | 8/17 | 8/17 |

- **TUM Desk 검색 비용** · 전체 63개 검색 47/48·590.6ms, 상위 6개 고정 45/48·77.4ms, 최대 16개 조기 종료 47/48·80.8ms. Intel N150, 영상 읽기 후 특징 검출부터 자세 검증까지의 지연 중앙값. [Desk 원시 결과](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/results/desk/metrics.json)
- **별도 촬영 Desk2** · 다른 촬영으로 107장 중 81장에 자세 반환. 기준 자세가 있는 106장 중 기존 검색 75장, 전체 이미지 ORB 검색 76장이 10cm·10° 이내. [별도 촬영 비교](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/desk2-retrieval)
- **Long Office** · 반환 위치 오차 중앙값 12.89cm. **TartanAir** · 전방과 우측으로 각각 지도를 제작. 야간 APE는 추적이 남은 18프레임에서 산출. [실행별 JSON·CSV](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results)

![TUM Desk 저장 지도 재위치추정과 모션 캡처 위치 비교](./desk-relocalization.gif)

[Long Office 점군](./office-map.png) · [TartanAir 동시 촬영 전방·우측](./night-views.png)

## RealSense에서 이어서 확인할 항목

- **D435i** · RGB·정렬 깊이·카메라 내부 파라미터의 시간과 해상도를 맞춰 RTAB-Map DB를 작성하고, 재시작 뒤 동일 DB에서 자세를 초기화. `map → odom`은 지도 위치 추정, `odom → camera_link`는 시각 오도메트리가 담당. [D435i·ROS 2 절차](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/realsense-ros2.md)
- **Isaac ROS** · D435i 스테레오에서 cuVSLAM·cuVGL로 지도와 초기 위치를 구하는 별도 실행 경로. [NVIDIA 공식 절차](https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/visual_global_localization/tutorials/tutorial_map_creation.html)

## 데이터와 이미지 출처

- **KITTI** · Andreas Geiger, Philip Lenz, Raquel Urtasun 및 KITTI 팀, *Are we ready for Autonomous Driving? The KITTI Vision Benchmark Suite*, CVPR 2012. 영상·기준 궤적에 실험 결과와 주석을 합성. [KITTI 데이터와 인용](https://www.cvlibs.net/datasets/kitti/) · [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)
- **Málaga Urban** · J. L. Blanco-Claraco 외, *The Málaga Urban Dataset*, IJRR 2014. [데이터](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/) · [논문](https://doi.org/10.1177/0278364913507326)
- **TUM RGB-D** · Jürgen Sturm 외, IROS 2012. [데이터](https://cvg.cit.tum.de/data/datasets/rgbd-dataset) · [논문](https://cvg.cit.tum.de/_media/spezial/bib/sturm12iros.pdf)
- **TartanAir V2** · Carnegie Mellon AirLab 및 공동 제작자. [데이터](https://tartanair.org/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
