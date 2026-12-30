# Möbius 주행 화면

[Möbius 965b2a3](https://github.com/YooJuno/perception_studio/tree/965b2a3b94a31f76e0ddf82285c048f2b363e53a)에서 실제 주행 영상과 점군에 검출 결과를 표시한 화면입니다. 여섯 장 모두 Ubuntu에서 1450×850으로 캡처했습니다.

## 입력과 처리

- [Argoverse 2 Sensor Dataset](https://www.argoverse.org/av2.html), Argo AI. Benjamin Wilson 외, *Argoverse 2: Next Generation Datasets for Self-driving Perception and Forecasting*, NeurIPS Datasets and Benchmarks 2021.
- 주행 `04994d08-156c-3018-9717-ba0e29be8153`의 145번째 프레임. 스캔 시각은 `315971500460100000` ns입니다.
- 카메라 YOLOX-s와 Standard 융합을 유지하고 LiDAR 검출기만 CenterPoint tiny(A)에서 TransFusion(B)으로 변경했습니다. 두 번 모두 단일 프레임에서 추적 이력과 모델 출력 캐시 없이 실행했습니다.
- `scene.png`와 `models.png`는 A, `overlay.png`와 `differences.png`는 A와 B의 비교입니다. `pedestrian-4.png`와 `pedestrian-26.png`는 A의 후보를 각각 선택해 왼쪽 전방 영상을 같은 배율로 확대한 것입니다.
- 네 번째 그림은 `front-left.jpg`의 같은 영역에 두 모델의 3D 박스 꼭짓점을 각각 투영했습니다. [앱의 비교 코드](https://github.com/YooJuno/perception_studio/blob/965b2a3b94a31f76e0ddf82285c048f2b363e53a/src/driving_frame_compare.hpp)는 같은 클래스에서 수평 거리 2m 이내인 박스를 일대일로 연결합니다. A의 #4와 B의 #17은 중심 간 수평 거리가 0.0279m입니다. A의 #26은 대응하는 박스가 없습니다. 앱 화면 보기에서 원본 `differences.png`를 볼 수 있습니다.

## 보행자 평가

모델 출력을 만든 뒤 [오류 집계 코드](https://github.com/YooJuno/perception_studio/blob/965b2a3b94a31f76e0ddf82285c048f2b363e53a/tools/driving_detection_failures.py)로 각 결과를 공식 주석과 대조했습니다. 자차 반경 30m, 동일 클래스, 수평 중심 거리 2m 이내의 일대일 대응을 적용했습니다. 화면 상단의 모델 간 비교에는 반경 필터를 적용하지 않았습니다.

| LiDAR 검출기 | 보행자 검출 | 주석과 대응 | 오검출 | 미검출 |
| --- | ---: | ---: | ---: | ---: |
| CenterPoint tiny | 14 | 8 | 6 | 3 |
| TransFusion | 3 | 3 | 0 | 8 |

4번과 26번에 가장 가까운 주석은 모두 `f9cfaaef-06e8-45c0-8904-8f6dc76a7d41`입니다. 수평 중심 거리는 각각 0.436m, 1.232m입니다.

## 출처와 이용 조건

원본 데이터에는 [Argoverse 이용 조건](https://www.argoverse.org/about.html)이 적용됩니다. 영상·점군에 추론 결과와 앱 인터페이스를 더한 이 폴더의 여섯 캡처도 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)으로 공유합니다.

## 인지 파이프라인

- `front.jpg`와 `front-left.jpg`는 같은 스캔에 사용한 전방 영상 두 장입니다. 원본 파일 시각은 각각 `315971500449927211` ns와 `315971500437425441` ns입니다.
- [그림에 사용한 좌표](../../../../../src/pages/utilities/mobius-pipeline.json)는 145번째 스캔의 LiDAR 검출 박스와 영상의 픽셀 좌표에서 구했습니다. 각 박스에 포함된 점은 모두 그렸고 주변 점은 최대 420개만 골랐습니다. 점군은 각 박스를 중심에 두고 비스듬히 내려다본 직교 투영입니다. 전방 사진에는 YOLOP가 찾은 두 영역의 윤곽을 표시했습니다.
- 보행자 #4와 #26은 위 A의 결과입니다. 같은 스캔에서 두 중심의 중점을 기준으로 점군과 박스를 함께 투영했습니다. 두 후보 모두 같은 좌전방 카메라의 보행자 박스와 겹침 비율을 계산했습니다. #4의 IoU는 74.8%입니다. #26의 12.1%는 그림에서 비교하기 위해 계산한 값으로 실제 연결은 성립하지 않았습니다.
- 차량 #23은 144번째부터 145번째 프레임까지 YOLOX-s와 TransFusion으로 연속 추론한 별도 결과입니다. 카메라와의 IoU는 추적 전 3D 검출 박스로 계산한 82.6%이며 34.0m는 추적 후의 거리입니다. 화면 B의 단일 프레임 비교에는 이 실행을 사용하지 않았습니다.
- 두 원본 사진과 영상·점군을 바탕으로 만든 그림 및 좌표도 위의 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)을 따릅니다.
