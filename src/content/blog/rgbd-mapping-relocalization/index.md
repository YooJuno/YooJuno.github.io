---
title: "RGB-D 맵핑과 저장 지도 재위치추정"
slug: "rgbd-mapping-relocalization"
date: "2026-11-29"
category: "Perception"
tags:
  - RGB-D
  - Visual Odometry
  - SLAM
  - Localization
  - ROS2
summary: "RGB-D와 차량 스테레오에서 지도를 만들고, 실내와 말라가 실제 도로에서 저장 지도 재위치추정 결과를 비교했다."
---

카메라가 움직이는 동안 얻은 시각 오도메트리로 색상 점군을 만들었다. 기록 후반을 따로 떼어 두고, 앞 구간에서 저장한 지도 파일을 새로 연 다음 각 프레임의 자세를 추정했다. 다음 프레임에 이전 자세를 넘기지 않아, 이 실험의 질의는 매번 지도 전체에서 시작한다. 코드와 재현 명령은 공개 레포에 있다. [RGB-D Map Lab](https://github.com/YooJuno/rgbd-map-lab)

## RGB-D 입력부터 지도까지

RGB와 정합 깊이의 타임스탬프를 20ms 안에서 짝짓는다. 기준 프레임의 ORB 점에 깊이가 있으면 카메라 내부 파라미터로 3D 점을 복원한다. 다음 RGB에서 찾은 2D 대응점과 함께 PnP-RANSAC으로 상대 자세를 계산한다. 인라이어 수와 이미지 내 분포, 재투영 오차, 사용할 수 있는 깊이의 일관성을 확인한 뒤 오도메트리를 갱신한다.

카메라가 10cm 이상 움직이거나 9° 이상 회전하거나 0.9초가 지나면 키프레임을 추가한다. 인접 프레임과 재방문 후보를 다시 맞춰 포즈 그래프를 최적화하고, 보정된 자세로 깊이를 투영해 3.5cm 복셀마다 위치와 색을 평균한다. 키프레임의 3D 특징과 기술자는 `feature_map.npz`, 시각화용 3D 점군은 `map.ply`에 담는다. 지도 좌표계는 첫 RGB 카메라의 optical frame이다.

![TUM Long Office에서 생성한 색상 점군과 저장 지도 재위치추정 결과](./office-map.png)

*TUM Long Office. 왼쪽은 색상 점군, 오른쪽은 초기 카메라의 X–Z 평면에서 본 키프레임과 질의 위치다.*

## 저장 지도에서 다시 위치 찾기

저장 파일을 열면 ORB 기술자의 비트 히스토그램으로 후보 키프레임을 순위화한다. 상위 후보에서 PnP로 자세를 계산한다. 인라이어가 충분하고 재투영 오차가 낮으면 검색을 중단하고, 검증이 약하면 최대 16개까지 확인한다. 끝까지 조건을 만족하지 못한 질의는 실패로 남긴다.

![책상 기록의 질의 영상과 저장 지도에서 추정한 위치의 애니메이션](./desk-relocalization.gif)

*TUM Desk 기록에서 생성한 GIF. 왼쪽은 맵핑에 쓰지 않은 RGB 영상이다. 오른쪽에서 채워진 점은 추정 위치, 빈 원은 모션 캡처 위치다.*

## 정확도와 계산 비용

| 기록 | 지도 추적 | 맵핑 APE RMSE 전 → 후 | 자세 반환 | 10cm·10° 이내 |
| --- | ---: | ---: | ---: | ---: |
| TUM Desk, Kinect | 143/143 | 5.54 → 3.00cm | 47/48 | 47/48 |
| TUM Long Office, Asus Xtion | 510/510 | 19.85 → 9.59cm | 75/75 | 0/75 |
| TartanAir Night, 전방 | 18/83 | 1.82 → 2.68cm | 11/17 | 11/17 |
| TartanAir Night, 우측 | 18/83 | 1.04 → 0.72cm | 8/17 | 8/17 |

맵핑 APE는 앞 구간에서 모션 캡처 또는 시뮬레이터 정답에 강체 정렬한 위치 RMSE다. 이 정렬을 그대로 후반부에 적용했다. Long Office는 지도 보정 후 APE가 줄었고 질의 75장 모두에 자세를 반환했다. 위치오차 중앙값은 12.89cm였다. 야간 APE는 맵핑에 성공한 18프레임만 설명한다. [실험 JSON과 질의 CSV](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results)

Desk 지도에서 63개 키프레임을 전부 검색하면 47/48장이 기준을 통과했고 질의 중앙값은 590.6ms였다. 6개 고정 후보는 45/48장과 77.4ms, 최대 16개에 조기 종료를 적용한 구성은 47/48장과 80.8ms였다. Intel N150에서 RGB-D를 메모리에 읽은 뒤 특징 검출, 후보 검색, 기하 검증까지 측정했다.

Desk 질의에서 깊이 검증을 꺼 RGB만 입력한 실행도 47/48장이 기준을 통과했다. 지도에는 RGB-D로 만든 3D 특징이 그대로 들어 있다. [RGB-only 결과](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/results/desk-rgb-only/metrics.json)

![TartanAir 야간 기록의 전방과 우측 카메라 동시 프레임](./night-views.png)

*TartanAir V2 `ArchVizTinyHouseNight`의 동일한 시각을 두 방향에서 본 영상이다. 방향별로 지도를 따로 만들었다. CLAHE를 쓰면 우측 기준 통과 수가 0에서 8로 늘었고, 전방은 기준 통과 수가 3에서 11로 늘면서 맵핑 추적 프레임은 38에서 18로 줄었다.*

## 별도로 촬영한 기록에 지도 재사용

같은 책상 네 개를 따로 촬영한 TUM Desk2에서 지도 재사용을 시험했다. Desk2 107장 중 81장에 자세를 반환했고, 모션 캡처 정답이 있는 106장 중 75장이 10cm·10° 이내에 들어왔다. Desk의 지도 제작 구간을 75%에서 전체로 늘려 키프레임을 63개에서 76개로 추가해도 기준을 통과한 수는 75장이었다. 정답은 두 촬영이 공유하는 모션 캡처 좌표계로 평가했다. 지도와 정답 간 정렬은 첫 촬영의 맵핑 구간에서만 계산했다. [TUM 수집 설명](https://webshare.cvg.cit.tum.de/g/rgbd/dataset/), [별도 촬영 재위치추정 GIF](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/media/desk2-relocalization.gif)

## 실제 도로 2D 점유지도와 후보 검색 개선

스페인 말라가의 차량 스테레오 영상으로 회전교차로와 접근 도로 약 270m를 재구성했다. 10Hz로 뽑은 412프레임에서 카메라 자세를 추적했다. 좌우 영상으로 깊이를 계산하고, 바닥으로 이어진 광선과 여러 키프레임에서 반복 관측한 장애물을 25cm 셀에 기록했다. GIF에서 흰색은 빈 공간, 짙은 색은 점유, 회색은 미관측이다. [Málaga Urban 원본 기록](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/), [점유지도와 생성 명령](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/road-grid.md)

![실제 도로의 왼쪽 카메라 영상과 2차원 점유지도 위 카메라 경로](./road-occupancy.gif)

기존 인덱스는 스테레오 깊이가 있는 ORB 특징만 검색에 썼다. 스테레오 깊이가 드문 구간에서 가까운 키프레임이 검색 순위에서 밀렸다. 새 지도는 키프레임마다 이미지 전체의 ORB 히스토그램을 따로 저장한다. 후보 순위는 이 히스토그램을 사용하고, 자세 검증은 기존 3D 랜드마크와 PnP를 사용한다. 같은 2D 지도에서 생성에 쓰지 않은 질의는 **21/52 → 52/52장**, 지연 중앙값은 **112 → 19ms**였다. 별도로 뽑은 51장은 **21/51 → 51/51장**이었다. 최초 묶음에서 질의 깊이를 꺼도 52장 모두에 자세를 반환했다. 저장한 오도메트리와 점유지도 PGM은 두 버전에서 바이트 단위로 일치했다. [질의별 결과](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/malaga03/retrieval)

![같은 말라가 2차원 점유지도에서 기존 ORB 검색과 전체 이미지 ORB 검색의 자세 반환 위치](./road-relocalization.png)

두 묶음은 한 번의 주행에서 지도 입력과 겹치지 않는 프레임을 뽑았다. 검색에는 GPS, 프레임 시각, 직전 자세를 넣지 않았다. 이후 프레임 시각으로 보간한 맵핑 궤적과 비교한 위치 차이 중앙값은 3.4cm와 4.4cm다. 이는 한 기록 안에서의 일관성이며, 도로 재방문과 절대 위치 정확도는 별도 검증이 필요하다. 새 검색을 별도 촬영 Desk2에 적용하면 10cm·10° 이내에 들어온 질의는 76장이었다. [Desk2 검색 비교](https://github.com/YooJuno/rgbd-map-lab/tree/main/docs/results/desk2-retrieval)

## RealSense로 이어서 검증할 부분

ROS 2에서 D435i를 사용할 때는 RGB와 정렬된 깊이, 카메라 내부 파라미터가 같은 해상도와 시간 기준으로 들어오는지 먼저 확인한다. RTAB-Map으로 한 바퀴 매핑해 DB를 닫고, 카메라를 이미 관측한 다른 위치에 둔 상태에서 동일 DB를 `localization` 모드로 로드한다. 이 단계에서 시각 오도메트리는 `odom → camera_link`, 지도 위치 추정은 `map → odom`을 갱신한다. 위 수치는 공개 기록을 재생해 얻었고, 이 절차의 실기 결과는 별도로 기록해야 한다. [RealSense·ROS 2 절차](https://github.com/YooJuno/rgbd-map-lab/blob/main/docs/realsense-ros2.md), [Isaac ROS D435i 지도 생성·재위치추정](https://nvidia-isaac-ros.github.io/v/release-5.1/concepts/visual_global_localization/tutorials/tutorial_map_creation.html)

## 자료

- Jürgen Sturm 외, *A Benchmark for the Evaluation of RGB-D SLAM Systems*, IROS 2012. GIF와 점군은 TUM RGB-D 공개 기록과 이 실험의 추정 결과를 합성했다. [TUM RGB-D](https://cvg.cit.tum.de/data/datasets/rgbd-dataset), [논문](https://cvg.cit.tum.de/_media/spezial/bib/sturm12iros.pdf)
- Carnegie Mellon AirLab과 공동 제작자의 TartanAir V2. 다방향 비교 그림은 CC BY 4.0 원본을 축소하고 프레임을 표시했다. [TartanAir V2](https://tartanair.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- J. L. Blanco-Claraco 외, *The Málaga Urban Dataset: High-rate Stereo and Lidars in a Realistic Urban Scenario*, IJRR 2014. 도로 GIF는 CC BY 4.0 원본 영상에 카메라 경로와 점유지도를 합성했다. [Málaga Urban](https://w3.ual.es/~jlblanco/datasets/malaga-urban-dataset/), [논문](https://doi.org/10.1177/0278364913507326)
