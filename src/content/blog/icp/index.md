---
title: "ICP (Iterative Closest Point)"
slug: "icp"
date: "2026-12-31"
createdAt: "2026-12-31T16:18:00+09:00"
category: "Perception"
tags:
  - LiDAR
  - ICP
  - Registration
  - Odometry
  - Mapping
summary: "2D·3D ICP의 대응점 탐색과 강체 변환 추정. Argoverse 2 교차로에서 스캔 간격에 따른 정합 오차와 로컬 맵 갱신 비교."
---

**ICP**는 두 포인트 클라우드의 대응점을 찾고, 대응 오차가 작아지도록 회전과 이동을 반복해서 조정한다.

<dl class="algorithm-io">
<dt>분류</dt><dd>포인트 클라우드 정합 · 2D 또는 3D</dd>
<dt>입력</dt><dd>현재 포인트 클라우드 P, 기준 포인트 클라우드 Q, 초기 변환 T₀</dd>
<dt>출력</dt><dd>P를 Q의 좌표계로 옮기는 회전 R과 이동 t. 점 p의 변환은 Rp + t.</dd>
</dl>

![Argoverse 2 교차로. 주황색 스캔의 직각 모서리가 23번의 자세 갱신을 거쳐 파란색 기준 모서리에 정렬된다.](./alignment.gif)

*Argoverse 2에서 직접 정합한 0.4초 간격의 두 스캔. 파란색은 기준 스캔, 주황색은 현재 스캔이다. 전체 3D 정합 결과에서 모서리 한 곳을 위에서 본 모습이다. 가로축은 전방 x, 세로축은 좌측 y이며 단위는 m다.*

## 정합 절차

1. **초기화**　P에 초기 변환 T₀ 적용. 이동 추정값이 없으면 단위 행렬 사용.
2. **대응점 탐색**　변환한 각 점에서 Q의 최근접점 검색. 거리 상한을 넘는 쌍 제외.
3. **변환 추정**　대응을 고정하고 점 쌍의 거리 제곱합을 최소화하는 보정량 ΔT 계산.
4. **자세 갱신**　T ← ΔT · T. 갱신한 자세에서 대응점 재탐색.
5. **종료**　변환 변화량이 임계값 미만이거나 최대 반복 횟수에 도달하면 종료.

Point-to-point ICP의 한 번의 갱신에서, 현재 자세로 옮긴 점을 pᵢ, 대응점을 qᵢ로 둔다.

```text
E(R, t) = Σᵢ ‖R pᵢ + t − qᵢ‖²
```

- **회전**　두 점 집합의 중심을 각각 뺀 뒤 교차 공분산 행렬을 특잇값 분해(SVD). 반사가 생기지 않도록 det(R) = 1로 제한.
- **이동**　회전한 현재 점 집합의 중심에서 기준 점 집합의 중심까지의 변위. t = q̄ − R p̄.
- **잔차**　첫 그림의 대응점 거리 RMSE는 0.730 m에서 0.283 m로 감소. 매 반복마다 대응점이 달라지므로 차량의 위치 오차와 구분.

## 2D·3D ICP

<div class="post-compact-table">

| 구분 | 2D ICP | 3D ICP |
| --- | --- | --- |
| 좌표 | x, y | x, y, z |
| 이동 | 전후, 좌우 | 전후, 좌우, 상하 |
| 회전 | yaw | roll, pitch, yaw |
| 자유도 | 3 · SE(2) | 6 · SE(3) |

</div>

- **2D**　높이와 기울기 변화가 작은 평면 주행. 3D 데이터를 수평면에 투영하면 높이가 다른 점도 같은 위치에 겹칠 수 있다.
- **3D**　경사로 진입, 차체 기울기, 층간 이동 등 높이와 회전 변화가 있는 구간.
- **관측 제약**　긴 복도에서 양옆 벽과 바닥만 관측하면 진행 방향 이동량을 결정하기 어렵다. 끝 벽이나 기둥이 추가되면 해당 방향의 제약이 생긴다. [평면 잔차와 복도 사례](/blog/lio/#lidar-정합)

## 정합 방식

<div class="post-compact-table">

| 방식 | 최소화하는 오차 |
| --- | --- |
| [Point-to-Point ICP][open3d] | 대응점 사이의 유클리드 거리 제곱 |
| [Point-to-Plane ICP](/blog/point-to-plane-icp/) | 현재 점에서 기준점의 접평면까지 수직 거리 제곱 |
| [GICP](/blog/gicp/) | 양쪽 점 주변의 공분산을 반영한 마할라노비스 거리 제곱 |
| [Colored ICP](/blog/colored-icp/) | 표면의 기하 오차와 색상 오차의 가중합 |

</div>

- **[Robust kernel][robust]**　큰 잔차를 갖는 대응점의 영향 축소.
- **[Multi-scale ICP][open3d]**　큰 복셀에서 초기 정합 후 작은 복셀에서 세부 정합.

## 원 논문의 부분 정합

[Besl·McKay, *A Method for Registration of 3-D Shapes* (1992)][icp]는 물체의 일부만 관측한 상태에서 대응점을 미리 지정하지 않고 3D 모델에 맞추는 문제를 다뤘다.

- **실험**　8개의 관측점을 11개 모델 점에 맞췄다. 점의 순서와 대응 관계를 지정하지 않고 6회 반복한 뒤 RMS 오차는 **0.438 mm**였다. [논문 VI-A절, 그림 4·5](https://graphics.stanford.edu/~smr/ICP/comparison/besl-mckay-icp-pami92.pdf#page=10)
- **수렴 조건**　원 논문처럼 모든 관측점의 최근접점을 찾고 고정된 대응점의 제곱 오차를 최소화하면 평균 제곱 오차는 증가하지 않는다. 초기 자세에 따라 다른 국소 최솟값에 도달할 수 있다.

## 스캔 간격

아래는 직접 구현한 Point-to-Point ICP의 결과다. 원 논문은 쿼터니언으로, 여기서는 SVD로 회전을 구했다. Argoverse 2 Sensor의 교차로에서 첫 스캔을 고정하고, 비교할 스캔만 교체했다. 각 실행의 초기 변환은 단위 행렬이다.

<div class="post-compact-table">

| 간격 | 2D ICP | 3D ICP | 기록 기준값 |
| ---: | ---: | ---: | ---: |
| 0.1 s | 0.316 m | 0.328 m | 0.329 m |
| 0.4 s | 1.178 m | 1.275 m | 1.298 m |
| 1.0 s | 0.722 m | 0.824 m | 3.425 m |

</div>

*첫 스캔 좌표계의 전방 이동량 Δx. 2D는 같은 3D 스캔을 x·y 평면에 투영한 결과다.*

![1초 간격의 두 스캔을 직접 맞춘 결과와 중간 스캔을 이용해 로컬 맵에 순차 정합한 결과. 왼쪽은 직각 모서리가 두 곳에 남고 오른쪽은 한 곳에 겹친다.](./interval.png)

- **왼쪽 · 직접 정합**　0번과 10번 스캔만 사용. 초기 위치에서 두 모서리의 간격이 대응 거리 상한 1.5 m를 초과했다. 60회 반복 후에도 전방 이동량을 2.60 m 작게 추정했다.
- **오른쪽 · 순차 정합**　1~10번 스캔을 차례로 로컬 맵에 정합. 직전 이동량으로 초기 자세를 예측한 결과, 10번 스캔의 전방 이동량은 3.399 m였다.

## 로컬 맵

한 번의 ICP로 두 포인트 클라우드 사이의 상대 자세를 구한다. 연속 스캔에서 센서의 위치와 회전을 시간 순서대로 추정하는 과정이 **LiDAR 오도메트리**다.

- **Scan-to-scan**　직전 스캔에 현재 스캔을 정합. 상대 변환을 순서대로 곱해 궤적 계산.
- **Scan-to-map**　이전 스캔들을 공통 좌표계에 누적한 로컬 맵에 현재 스캔을 정합.

![연속 31개 스캔의 로컬 맵 갱신. 파란색은 이전에 누적한 지도, 주황색은 새로 정합한 스캔, 검은 선은 추정 궤적이다.](./local-map.gif)

*3초간의 로컬 맵. 검은 선은 추정 궤적, 주황색은 현재 스캔, 파란색은 이전 스캔에서 유지한 포인트다.*

1. **첫 스캔**　센서 위치를 원점으로 설정. 첫 포인트 클라우드를 복셀로 줄여 지도에 저장.
2. **두 번째 스캔**　첫 스캔으로 만든 지도에 정합. 첫 상대 변환 계산.
3. **이후 스캔**　직전 상대 변환으로 자세 예측 → 로컬 맵에 정합 → 보정한 자세로 현재 포인트 추가.
4. **지도 관리**　0.2 m 복셀당 한 점을 유지하고 현재 센서에서 수평 거리 35 m를 벗어난 점 제거.

**전역 지도**는 주행 전체를 공통 좌표계에 누적한다. 재방문 구간의 상대 자세를 제약으로 추가하고 전체 궤적을 최적화하면 누적 오차를 줄일 수 있다. [루프 클로저](/blog/loop-closure/) · [LiDAR SLAM](/blog/lidar-slam/)

## KISS-ICP

[KISS-ICP](/blog/kiss-icp/)는 point-to-point ICP를 3D LiDAR 오도메트리에 적용한다. 직전 움직임으로 스캔 왜곡을 보정하고, 자세 예측 오차에 따라 대응 거리 상한을 조절한다. 복셀 해시로 관리하는 로컬 맵에 매 스캔을 맞춰 첫 스캔 기준 위치와 회전을 추정한다. [논문][kiss] · [구현][implementation]

## 실험 조건

- **데이터**　[Argoverse 2 Sensor][av2] validation · 로그 `04994d08-156c-3018-9717-ba0e29be8153`의 첫 31개 스캔.
- **좌표계**　상단 LiDAR 위치를 원점으로 사용. 축 방향은 차량 기준. 수평 거리 3–35 m, 높이 −1.25–3 m.
- **구현**　[Python 실험 코드](/content/downloads/blog/icp/icp.py) · NumPy, SciPy, PyArrow. 표와 그림은 직접 구현한 point-to-point ICP 결과.
- **파라미터**　복셀 0.2 m, 대응 거리 상한 1.5 m, 최대 60회, 종료 조건 ‖ΔT − I‖<sub>F</sub> < 10⁻⁵.
- **검증**　기록된 차량 자세는 정합 후 기준값 계산에만 사용. 순차 정합의 3초 시점 3차원 위치 오차 5.3 cm.

*그림과 GIF는 Wilson 외의 [Argoverse 2][av2-paper] LiDAR 데이터에서 생성했다. [CC BY-NC-SA 4.0][license]*

[icp]: https://graphics.stanford.edu/~smr/ICP/comparison/besl-mckay-icp-pami92.pdf
[open3d]: https://www.open3d.org/docs/latest/tutorial/t_pipelines/t_icp_registration.html
[robust]: https://www.open3d.org/docs/latest/tutorial/t_pipelines/t_robust_kernel.html
[kiss]: https://www.ipb.uni-bonn.de/wp-content/papercite-data/pdf/vizzo2023ral.pdf
[implementation]: https://github.com/PRBonn/kiss-icp/blob/v1.3.0/cpp/kiss_icp/pipeline/KissICP.cpp
[av2]: https://www.argoverse.org/av2
[av2-paper]: https://arxiv.org/abs/2301.00493
[license]: https://creativecommons.org/licenses/by-nc-sa/4.0/
